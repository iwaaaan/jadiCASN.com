package middleware

import (
	"strings"
	"time"

	contractshttp "github.com/goravel/framework/contracts/http"

	"goravel/app/facades"
	"goravel/app/http/responses"
	"goravel/app/services"
)

type requestIDMiddleware struct{}

func RequestID() contractshttp.Middleware {
	return &requestIDMiddleware{}
}

func (m *requestIDMiddleware) Signature() string {
	return "maucasn_request_id"
}

func (m *requestIDMiddleware) Handle(ctx contractshttp.Context) {
	start := time.Now()
	reqID := strings.TrimSpace(ctx.Request().Header("X-Request-ID", ""))
	if reqID == "" {
		if gen, err := services.NewUUIDv4(); err == nil {
			reqID = gen
		} else {
			reqID = "req-fallback"
		}
	}

	ctx.WithValue(responses.ContextKeyRequestID, reqID)
	ctx.Response().Header("X-Request-ID", reqID)

	ctx.Request().Next()

	durationMs := time.Since(start).Milliseconds()
	status := 200
	if orig := ctx.Response().Origin(); orig != nil {
		status = orig.Status()
	}

	facades.Log().With(map[string]any{
		"request_id":  reqID,
		"method":      ctx.Request().Method(),
		"path":        ctx.Request().Path(),
		"status":      status,
		"duration_ms": durationMs,
	}).Info("http_request")
}
