package v1

import (
	"net/http"
	"strconv"

	contractshttp "github.com/goravel/framework/contracts/http"

	"goravel/app/http/responses"
	"goravel/app/services"
)

type FormationController struct {
	svc *services.FormationService
}

func NewFormationController() *FormationController {
	return &FormationController{
		svc: services.NewFormationService(),
	}
}

func (c *FormationController) Index(ctx contractshttp.Context) contractshttp.Response {
	page, _ := strconv.Atoi(ctx.Request().Query("page", "1"))
	perPage, _ := strconv.Atoi(ctx.Request().Query("per_page", "20"))

	rows, total, err := c.svc.List(services.FormationFilter{
		Query:           ctx.Request().Query("q", ""),
		Instansi:        ctx.Request().Query("instansi", ""),
		JenisPengadaan:  ctx.Request().Query("jenis_pengadaan", ""),
		GroupPendidikan: ctx.Request().Query("jenjang", ""),
		Lokasi:          ctx.Request().Query("lokasi", ""),
		Page:            page,
		PerPage:         perPage,
	})
	if err != nil {
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memuat daftar formasi", nil)
	}

	if page < 1 {
		page = 1
	}
	if perPage < 1 || perPage > 100 {
		perPage = 20
	}

	return responses.Success(ctx, http.StatusOK, map[string]any{
		"formations": rows,
		"total":      total,
		"page":       page,
		"per_page":   perPage,
	})
}

func (c *FormationController) Show(ctx contractshttp.Context) contractshttp.Response {
	id := ctx.Request().Route("id")
	row, err := c.svc.GetByExternalID(id)
	if err != nil {
		return responses.Error(ctx, http.StatusNotFound, "NOT_FOUND", "Formasi tidak ditemukan", nil)
	}
	return responses.Success(ctx, http.StatusOK, row)
}
