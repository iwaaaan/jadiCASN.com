package v1

import (
	"net/http"
	"strings"
	"time"

	contractshttp "github.com/goravel/framework/contracts/http"

	"goravel/app/facades"
	"goravel/app/http/middleware"
	"goravel/app/http/responses"
	"goravel/app/models"
)

type SupportController struct{}

func NewSupportController() *SupportController {
	return &SupportController{}
}

func (c *SupportController) List(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	kind := strings.ToLower(strings.TrimSpace(ctx.Request().Query("type", "ticket")))
	if kind != "feedback" {
		kind = "ticket"
	}

	var items []models.SupportTicket
	if err := facades.Orm().Query().
		Where("user_id = ? AND type = ?", user.ID, kind).
		Order("created_at DESC").
		Limit(50).
		Find(&items); err != nil {
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memuat daftar", nil)
	}

	return responses.Success(ctx, http.StatusOK, map[string]any{
		"items": items,
	})
}

func (c *SupportController) Create(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	var req struct {
		Type     string `json:"type"`
		Category string `json:"category"`
		Subject  string `json:"subject"`
		Message  string `json:"message"`
	}
	if err := ctx.Request().Bind(&req); err != nil {
		return responses.Error(ctx, http.StatusBadRequest, "VALIDATION_ERROR", "Format permintaan tidak valid", nil)
	}

	kind := strings.ToLower(strings.TrimSpace(req.Type))
	if kind != "ticket" && kind != "feedback" {
		return responses.Error(ctx, http.StatusUnprocessableEntity, "VALIDATION_ERROR", "Tipe harus ticket atau feedback", nil)
	}

	subject := strings.TrimSpace(req.Subject)
	message := strings.TrimSpace(req.Message)
	if subject == "" || len([]rune(subject)) > 200 {
		return responses.Error(ctx, http.StatusUnprocessableEntity, "VALIDATION_ERROR", "Judul/subjek wajib diisi (maksimal 200 karakter)", nil)
	}
	if message == "" || len([]rune(message)) > 3000 {
		return responses.Error(ctx, http.StatusUnprocessableEntity, "VALIDATION_ERROR", "Isi pesan wajib diisi (maksimal 3000 karakter)", nil)
	}

	cat := strings.TrimSpace(req.Category)
	if kind == "feedback" {
		cat = "Kritik & Saran"
	} else if cat == "" {
		cat = "Lainnya"
	}

	now := time.Now().UTC()
	item := models.SupportTicket{
		UserID:    user.ID,
		Type:      kind,
		Category:  cat,
		Subject:   subject,
		Message:   message,
		Status:    "open",
		CreatedAt: now,
		UpdatedAt: now,
	}
	if err := facades.Orm().Query().Create(&item); err != nil {
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal menyimpan kiriman", nil)
	}

	return responses.Success(ctx, http.StatusCreated, item)
}
