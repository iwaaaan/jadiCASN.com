package v1

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	contractshttp "github.com/goravel/framework/contracts/http"

	"goravel/app/facades"
	"goravel/app/http/middleware"
	"goravel/app/http/responses"
	"goravel/app/models"
	"goravel/app/services"
)

type AuthController struct {
	authSvc *services.AuthService
}

func NewAuthController() *AuthController {
	return &AuthController{
		authSvc: services.NewAuthService(),
	}
}

func serializeUser(u *models.User) map[string]any {
	return map[string]any{
		"id":                      u.ID,
		"uuid":                    u.UUID,
		"name":                    u.Name,
		"display_name":            u.DisplayName(),
		"email":                   u.Email,
		"role":                    u.Role,
		"phone_wa":                u.PhoneWA,
		"domicile_province":       u.DomicileProvince,
		"domicile_city":           u.DomicileCity,
		"education_level":         u.EducationLevel,
		"alma_mater":              u.AlmaMater,
		"study_program":           u.StudyProgram,
		"graduation_year":         u.GraduationYear,
		"target_instansi":         u.TargetInstansi,
		"target_jabatan":          u.TargetJabatan,
		"onboarding_step":         u.OnboardingStep(),
		"onboarding_completed_at": u.OnboardingCompletedAt,
		"avatar_url":              u.AvatarURL,
		"is_active":               u.IsActive,
		"is_name_masked":          u.IsNameMasked,
		"created_at":              u.CreatedAt,
	}
}

func (c *AuthController) Register(ctx contractshttp.Context) contractshttp.Response {
	var in services.RegisterInput
	if err := ctx.Request().Bind(&in); err != nil {
		return responses.Error(ctx, http.StatusBadRequest, "INVALID_JSON", "Format JSON tidak valid", nil)
	}

	user, token, err := c.authSvc.Register(ctx, in)
	if err != nil {
		if errors.Is(err, services.ErrEmailAlreadyTaken) {
			return responses.Error(ctx, http.StatusConflict, "EMAIL_TAKEN", err.Error(), nil)
		}
		if errors.Is(err, services.ErrRegistrationRestricted) {
			return responses.Error(ctx, http.StatusForbidden, "REGISTRATION_RESTRICTED", err.Error(), nil)
		}
		if errors.Is(err, services.ErrValidationFailed) {
			return responses.Error(ctx, http.StatusUnprocessableEntity, "VALIDATION_ERROR", err.Error(), nil)
		}
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal mendaftarkan akun", nil)
	}

	return responses.Success(ctx, http.StatusCreated, map[string]any{
		"token": token,
		"user":  serializeUser(user),
	})
}

func (c *AuthController) Login(ctx contractshttp.Context) contractshttp.Response {
	var in services.LoginInput
	if err := ctx.Request().Bind(&in); err != nil {
		return responses.Error(ctx, http.StatusBadRequest, "INVALID_JSON", "Format JSON tidak valid", nil)
	}

	user, token, err := c.authSvc.Login(ctx, in)
	if err != nil {
		if errors.Is(err, services.ErrInvalidCredentials) {
			return responses.Error(ctx, http.StatusUnauthorized, "INVALID_CREDENTIALS", err.Error(), nil)
		}
		if errors.Is(err, services.ErrAccountDisabled) {
			return responses.Error(ctx, http.StatusForbidden, "ACCOUNT_DISABLED", err.Error(), nil)
		}
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memproses login", nil)
	}

	return responses.Success(ctx, http.StatusOK, map[string]any{
		"token": token,
		"user":  serializeUser(user),
	})
}

func (c *AuthController) Refresh(ctx contractshttp.Context) contractshttp.Response {
	rawAuth := strings.TrimSpace(ctx.Request().Header("Authorization", ""))
	oldToken := rawAuth
	if strings.HasPrefix(strings.ToLower(rawAuth), "bearer ") {
		oldToken = strings.TrimSpace(rawAuth[7:])
	}

	var user models.User
	if err := facades.Auth(ctx).User(&user); err == nil && user.ID > 0 {
		if user.ActiveTokenHash == "" || subtle.ConstantTimeCompare([]byte(user.ActiveTokenHash), []byte(services.HashToken(oldToken))) != 1 {
			return responses.Error(ctx, http.StatusUnauthorized, "SESSION_REVOKED", "Akun Anda sedang aktif di perangkat atau browser lain. Sesi ini otomatis keluar.", nil)
		}
	}

	token, err := facades.Auth(ctx).Refresh()
	if err != nil || token == "" {
		return responses.Error(ctx, http.StatusUnauthorized, "REFRESH_FAILED", "Sesi tidak dapat diperbarui, silakan login kembali", nil)
	}
	if user.ID > 0 {
		_ = c.authSvc.UpdateActiveToken(user.ID, token)
	}
	return responses.Success(ctx, http.StatusOK, map[string]any{
		"token": token,
	})
}

func (c *AuthController) Logout(ctx contractshttp.Context) contractshttp.Response {
	if user := middleware.CurrentUser(ctx); user != nil {
		_ = c.authSvc.ClearActiveToken(user.ID)
	}
	_ = facades.Auth(ctx).Logout()
	return responses.Success(ctx, http.StatusOK, map[string]any{
		"logged_out": true,
	})
}

func (c *AuthController) Me(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}
	return responses.Success(ctx, http.StatusOK, serializeUser(user))
}

func (c *AuthController) UpdateMe(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	var in services.UpdateProfileInput
	if err := ctx.Request().Bind(&in); err != nil {
		return responses.Error(ctx, http.StatusBadRequest, "INVALID_JSON", "Format JSON tidak valid", nil)
	}

	updated, err := c.authSvc.UpdateProfile(user, in)
	if err != nil {
		if errors.Is(err, services.ErrValidationFailed) {
			return responses.Error(ctx, http.StatusUnprocessableEntity, "VALIDATION_ERROR", err.Error(), nil)
		}
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memperbarui profil", nil)
	}
	return responses.Success(ctx, http.StatusOK, serializeUser(updated))
}

const maxAvatarBytes = 2 * 1024 * 1024 // 2 MB

func (c *AuthController) UploadAvatar(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	req := ctx.Request().Origin()
	if req == nil {
		return responses.Error(ctx, http.StatusBadRequest, "INVALID_REQUEST", "Permintaan tidak valid", nil)
	}
	if err := req.ParseMultipartForm(maxAvatarBytes); err != nil {
		return responses.Error(ctx, http.StatusUnprocessableEntity, "VALIDATION_ERROR", "Format unggahan harus multipart/form-data", nil)
	}

	file, _, err := req.FormFile("avatar")
	if err != nil {
		return responses.Error(ctx, http.StatusUnprocessableEntity, "VALIDATION_ERROR", "Berkas foto profil (avatar) wajib dipilih", nil)
	}
	defer func() { _ = file.Close() }()

	data, err := io.ReadAll(io.LimitReader(file, maxAvatarBytes+1))
	if err != nil {
		return responses.Error(ctx, http.StatusBadRequest, "INVALID_FILE", "Gagal membaca berkas foto", nil)
	}
	if len(data) == 0 {
		return responses.Error(ctx, http.StatusUnprocessableEntity, "VALIDATION_ERROR", "Berkas foto kosong", nil)
	}
	if len(data) > maxAvatarBytes {
		return responses.Error(ctx, http.StatusUnprocessableEntity, "VALIDATION_ERROR", "Ukuran foto maksimal 2 MB", nil)
	}

	mimeType := http.DetectContentType(data)
	var ext string
	switch mimeType {
	case "image/jpeg":
		ext = ".jpg"
	case "image/png":
		ext = ".png"
	case "image/webp":
		ext = ".webp"
	default:
		return responses.Error(ctx, http.StatusUnprocessableEntity, "VALIDATION_ERROR", "Format foto harus JPG, PNG, atau WebP", nil)
	}

	updated, err := c.authSvc.UpdateAvatar(user, data, ext)
	if err != nil {
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal menyimpan foto profil", nil)
	}
	return responses.Success(ctx, http.StatusOK, serializeUser(updated))
}

func (c *AuthController) DeleteAvatar(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	updated, err := c.authSvc.DeleteAvatar(user)
	if err != nil {
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal menghapus foto profil", nil)
	}
	return responses.Success(ctx, http.StatusOK, serializeUser(updated))
}

func envOrConfig(key string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	if v, ok := facades.Config().Env(key, "").(string); ok {
		return strings.TrimSpace(v)
	}
	return ""
}

func googleOAuthConfig(ctx contractshttp.Context) (clientID, clientSecret, redirectURL string) {
	clientID = envOrConfig("GOOGLE_CLIENT_ID")
	clientSecret = envOrConfig("GOOGLE_CLIENT_SECRET")
	redirectURL = envOrConfig("GOOGLE_REDIRECT_URL")
	if redirectURL == "" {
		scheme := "http"
		if strings.EqualFold(ctx.Request().Header("X-Forwarded-Proto", ""), "https") ||
			(ctx.Request().Origin() != nil && ctx.Request().Origin().TLS != nil) {
			scheme = "https"
		}
		host := strings.TrimSpace(ctx.Request().Host())
		if host == "" {
			host = "127.0.0.1:3000"
		}
		redirectURL = scheme + "://" + host + "/api/v1/auth/google/callback"
	}
	return clientID, clientSecret, redirectURL
}

func (c *AuthController) Providers(ctx contractshttp.Context) contractshttp.Response {
	clientID, clientSecret, _ := googleOAuthConfig(ctx)
	return responses.Success(ctx, http.StatusOK, map[string]any{
		"google":            clientID != "" && clientSecret != "",
		"registration_mode": c.authSvc.GetRegistrationMode(),
	})
}

func (c *AuthController) GoogleRedirect(ctx contractshttp.Context) contractshttp.Response {
	clientID, clientSecret, redirectURL := googleOAuthConfig(ctx)
	if clientID == "" || clientSecret == "" {
		return ctx.Response().Redirect(http.StatusFound, "/#/login?google_error=not_configured")
	}

	var stateBytes [16]byte
	if _, err := rand.Read(stateBytes[:]); err != nil {
		return ctx.Response().Redirect(http.StatusFound, "/#/login?google_error=oauth_failed")
	}
	state := hex.EncodeToString(stateBytes[:])

	isSecure := strings.HasPrefix(redirectURL, "https://")
	ctx.Response().Cookie(contractshttp.Cookie{
		Name:     "maucasn_oauth_state",
		Value:    state,
		MaxAge:   300,
		Path:     "/",
		Secure:   isSecure,
		HttpOnly: true,
		SameSite: "Lax",
	})

	q := url.Values{}
	q.Set("client_id", clientID)
	q.Set("redirect_uri", redirectURL)
	q.Set("response_type", "code")
	q.Set("scope", "openid email profile")
	q.Set("state", state)
	q.Set("prompt", "select_account")

	return ctx.Response().Redirect(http.StatusFound, "https://accounts.google.com/o/oauth2/v2/auth?"+q.Encode())
}

func (c *AuthController) GoogleCallback(ctx contractshttp.Context) contractshttp.Response {
	clientID, clientSecret, redirectURL := googleOAuthConfig(ctx)
	if clientID == "" || clientSecret == "" {
		return ctx.Response().Redirect(http.StatusFound, "/#/login?google_error=not_configured")
	}

	isSecure := strings.HasPrefix(redirectURL, "https://")
	clearStateCookie := func() {
		ctx.Response().Cookie(contractshttp.Cookie{
			Name:     "maucasn_oauth_state",
			Value:    "",
			MaxAge:   -1,
			Path:     "/",
			Secure:   isSecure,
			HttpOnly: true,
			SameSite: "Lax",
		})
	}

	if errParam := strings.TrimSpace(ctx.Request().Query("error", "")); errParam != "" {
		clearStateCookie()
		return ctx.Response().Redirect(http.StatusFound, "/#/login?google_error=cancelled")
	}

	state := strings.TrimSpace(ctx.Request().Query("state", ""))
	expectedState := strings.TrimSpace(ctx.Request().Cookie("maucasn_oauth_state", ""))
	clearStateCookie()
	if state == "" || expectedState == "" || subtle.ConstantTimeCompare([]byte(state), []byte(expectedState)) != 1 {
		return ctx.Response().Redirect(http.StatusFound, "/#/login?google_error=state_mismatch")
	}

	code := strings.TrimSpace(ctx.Request().Query("code", ""))
	if code == "" {
		return ctx.Response().Redirect(http.StatusFound, "/#/login?google_error=oauth_failed")
	}

	httpClient := &http.Client{Timeout: 12 * time.Second}
	form := url.Values{}
	form.Set("code", code)
	form.Set("client_id", clientID)
	form.Set("client_secret", clientSecret)
	form.Set("redirect_uri", redirectURL)
	form.Set("grant_type", "authorization_code")

	tokenResp, err := httpClient.PostForm("https://oauth2.googleapis.com/token", form)
	if err != nil {
		return ctx.Response().Redirect(http.StatusFound, "/#/login?google_error=oauth_failed")
	}
	defer tokenResp.Body.Close()

	var tokenBody struct {
		AccessToken string `json:"access_token"`
	}
	if tokenResp.StatusCode != http.StatusOK || json.NewDecoder(io.LimitReader(tokenResp.Body, 1<<20)).Decode(&tokenBody) != nil || tokenBody.AccessToken == "" {
		return ctx.Response().Redirect(http.StatusFound, "/#/login?google_error=oauth_failed")
	}

	userReq, err := http.NewRequest(http.MethodGet, "https://www.googleapis.com/oauth2/v2/userinfo", nil)
	if err != nil {
		return ctx.Response().Redirect(http.StatusFound, "/#/login?google_error=oauth_failed")
	}
	userReq.Header.Set("Authorization", "Bearer "+tokenBody.AccessToken)

	userResp, err := httpClient.Do(userReq)
	if err != nil {
		return ctx.Response().Redirect(http.StatusFound, "/#/login?google_error=oauth_failed")
	}
	defer userResp.Body.Close()

	var googleUser struct {
		Email         string `json:"email"`
		VerifiedEmail bool   `json:"verified_email"`
		Name          string `json:"name"`
		Picture       string `json:"picture"`
	}
	if userResp.StatusCode != http.StatusOK || json.NewDecoder(io.LimitReader(userResp.Body, 1<<20)).Decode(&googleUser) != nil {
		return ctx.Response().Redirect(http.StatusFound, "/#/login?google_error=oauth_failed")
	}
	if !googleUser.VerifiedEmail || strings.TrimSpace(googleUser.Email) == "" {
		return ctx.Response().Redirect(http.StatusFound, "/#/login?google_error=unverified_email")
	}

	_, jwtToken, err := c.authSvc.FindOrCreateGoogleUser(ctx, googleUser.Email, googleUser.Name, googleUser.Picture)
	if err != nil {
		if errors.Is(err, services.ErrAccountDisabled) {
			return ctx.Response().Redirect(http.StatusFound, "/#/login?google_error=account_disabled")
		}
		if errors.Is(err, services.ErrRegistrationRestricted) {
			return ctx.Response().Redirect(http.StatusFound, "/#/login?google_error=registration_restricted")
		}
		return ctx.Response().Redirect(http.StatusFound, "/#/login?google_error=oauth_failed")
	}

	return ctx.Response().Redirect(http.StatusFound, "/#/login?google_token="+url.QueryEscape(jwtToken))
}
