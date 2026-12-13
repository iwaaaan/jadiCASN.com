package middleware

import (
	"crypto/subtle"
	"net/http"
	"strings"

	contractsauth "github.com/goravel/framework/contracts/auth"
	contractshttp "github.com/goravel/framework/contracts/http"

	"goravel/app/facades"
	"goravel/app/http/responses"
	"goravel/app/models"
	"goravel/app/services"
)

const ContextKeyAuthUser = "maucasn_auth_user"

type jwtAuthMiddleware struct {
	allowRefreshWindow bool
}

func JwtAuth() contractshttp.Middleware {
	return &jwtAuthMiddleware{allowRefreshWindow: false}
}

func JwtRefreshAuth() contractshttp.Middleware {
	return &jwtAuthMiddleware{allowRefreshWindow: true}
}

func (m *jwtAuthMiddleware) Signature() string {
	if m.allowRefreshWindow {
		return "maucasn_jwt_refresh"
	}
	return "maucasn_jwt_auth"
}

func (m *jwtAuthMiddleware) Handle(ctx contractshttp.Context) {
	rawAuth := strings.TrimSpace(ctx.Request().Header("Authorization", ""))
	if rawAuth == "" {
		abortUnauthorized(ctx, "Token autentikasi tidak ditemukan")
		return
	}
	token := rawAuth
	if strings.HasPrefix(strings.ToLower(rawAuth), "bearer ") {
		token = strings.TrimSpace(rawAuth[7:])
	}
	if token == "" {
		abortUnauthorized(ctx, "Format Bearer token tidak valid")
		return
	}

	_, err := facades.Auth(ctx).Parse(token)
	if err != nil {
		if m.allowRefreshWindow && strings.Contains(strings.ToLower(err.Error()), "expired") {
			// Allow refresh handler to attempt facades.Auth(ctx).Refresh() within refresh_ttl
			ctx.Request().Next()
			return
		}
		if errors.IsTokenExpired(err) && m.allowRefreshWindow {
			ctx.Request().Next()
			return
		}
		abortUnauthorized(ctx, "Token tidak valid atau telah kedaluwarsa")
		return
	}

	var user models.User
	if err := facades.Auth(ctx).User(&user); err != nil || user.ID == 0 {
		abortUnauthorized(ctx, "Pengguna tidak ditemukan untuk token ini")
		return
	}

	if !user.IsActive {
		abortForbiddenWithCode(ctx, "ACCOUNT_DISABLED", "Akun Anda dinonaktifkan oleh administrator.")
		return
	}

	if !m.allowRefreshWindow {
		incomingHash := services.HashToken(token)
		if user.ActiveTokenHash == "" || subtle.ConstantTimeCompare([]byte(user.ActiveTokenHash), []byte(incomingHash)) != 1 {
			abortUnauthorizedWithCode(ctx, "SESSION_REVOKED", "Akun Anda sedang aktif di perangkat atau browser lain. Sesi ini otomatis keluar.")
			return
		}
	}

	ctx.WithValue(ContextKeyAuthUser, &user)
	ctx.Request().Next()
}

func CurrentUser(ctx contractshttp.Context) *models.User {
	if val := ctx.Value(ContextKeyAuthUser); val != nil {
		if u, ok := val.(*models.User); ok && u != nil && u.ID > 0 {
			return u
		}
	}
	var user models.User
	if err := facades.Auth(ctx).User(&user); err == nil && user.ID > 0 {
		return &user
	}
	return nil
}

func abortUnauthorized(ctx contractshttp.Context, msg string) {
	abortUnauthorizedWithCode(ctx, "UNAUTHORIZED", msg)
}

func abortUnauthorizedWithCode(ctx contractshttp.Context, code, msg string) {
	_ = ctx.Response().Json(http.StatusUnauthorized, map[string]any{
		"error": responses.ErrorBody{
			Code:    code,
			Message: msg,
		},
		"meta": responses.MetaPayload{
			RequestID: responses.GetRequestID(ctx),
		},
	}).Abort()
}

func abortForbiddenWithCode(ctx contractshttp.Context, code, msg string) {
	_ = ctx.Response().Json(http.StatusForbidden, map[string]any{
		"error": responses.ErrorBody{
			Code:    code,
			Message: msg,
		},
		"meta": responses.MetaPayload{
			RequestID: responses.GetRequestID(ctx),
		},
	}).Abort()
}

type adminOnlyMiddleware struct{}

func AdminOnly() contractshttp.Middleware {
	return &adminOnlyMiddleware{}
}

func (m *adminOnlyMiddleware) Signature() string {
	return "maucasn_admin_only"
}

func (m *adminOnlyMiddleware) Handle(ctx contractshttp.Context) {
	u := CurrentUser(ctx)
	if u == nil || strings.ToLower(strings.TrimSpace(u.Role)) != "admin" {
		abortForbiddenWithCode(ctx, "FORBIDDEN", "Akses khusus administrator.")
		return
	}
	ctx.Request().Next()
}

type tokenErrChecker struct{}

var errors tokenErrChecker

func (tokenErrChecker) IsTokenExpired(err error) bool {
	if err == nil {
		return false
	}
	_ = contractsauth.Payload{}
	msg := strings.ToLower(err.Error())
	return strings.Contains(msg, "token is expired") || strings.Contains(msg, "token expired")
}
