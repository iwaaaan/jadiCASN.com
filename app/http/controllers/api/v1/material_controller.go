package v1

import (
	"errors"
	"net/http"
	"strings"

	contractshttp "github.com/goravel/framework/contracts/http"

	"goravel/app/http/middleware"
	"goravel/app/http/responses"
	"goravel/app/services"
)

type MaterialController struct {
	materialSvc *services.MaterialService
}

func NewMaterialController() *MaterialController {
	return &MaterialController{
		materialSvc: services.NewMaterialService(),
	}
}

func (c *MaterialController) Index(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	res, err := c.materialSvc.ListWithProgress(user.ID)
	if err != nil {
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memuat daftar materi", nil)
	}
	return responses.Success(ctx, http.StatusOK, res)
}

func (c *MaterialController) Show(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	slug := strings.TrimSpace(ctx.Request().Route("slug"))
	res, err := c.materialSvc.GetBySlug(slug, user.ID)
	if err != nil {
		if errors.Is(err, services.ErrMaterialNotFound) {
			return responses.Error(ctx, http.StatusNotFound, "NOT_FOUND", err.Error(), nil)
		}
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memuat topik materi", nil)
	}
	return responses.Success(ctx, http.StatusOK, res)
}

func (c *MaterialController) ToggleComplete(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	slug := strings.TrimSpace(ctx.Request().Route("slug"))
	isCompleted, err := c.materialSvc.ToggleComplete(slug, user.ID)
	if err != nil {
		if errors.Is(err, services.ErrMaterialNotFound) {
			return responses.Error(ctx, http.StatusNotFound, "NOT_FOUND", err.Error(), nil)
		}
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memperbarui status materi", nil)
	}
	return responses.Success(ctx, http.StatusOK, map[string]any{
		"slug":         slug,
		"is_completed": isCompleted,
	})
}
