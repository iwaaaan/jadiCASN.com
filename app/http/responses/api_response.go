package responses

import (
	contractshttp "github.com/goravel/framework/contracts/http"
)

const ContextKeyRequestID = "maucasn_request_id"

type MetaPayload struct {
	RequestID string `json:"request_id"`
}

type ErrorBody struct {
	Code    string `json:"code"`
	Message string `json:"message"`
	Details any    `json:"details,omitempty"`
}

func GetRequestID(ctx contractshttp.Context) string {
	if val := ctx.Value(ContextKeyRequestID); val != nil {
		if s, ok := val.(string); ok && s != "" {
			return s
		}
	}
	return ctx.Request().Header("X-Request-ID", "")
}

func Success(ctx contractshttp.Context, status int, data any) contractshttp.Response {
	return ctx.Response().Json(status, map[string]any{
		"data": data,
		"meta": MetaPayload{
			RequestID: GetRequestID(ctx),
		},
	})
}

func Error(ctx contractshttp.Context, status int, code, message string, details any) contractshttp.Response {
	return ctx.Response().Json(status, map[string]any{
		"error": ErrorBody{
			Code:    code,
			Message: message,
			Details: details,
		},
		"meta": MetaPayload{
			RequestID: GetRequestID(ctx),
		},
	})
}
