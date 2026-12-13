package v1

import (
	"net/http"
	"time"

	contractshttp "github.com/goravel/framework/contracts/http"

	"goravel/app/http/middleware"
	"goravel/app/http/responses"
	"goravel/app/services"
)

type DashboardController struct {
	dashboardSvc *services.DashboardService
}

func NewDashboardController() *DashboardController {
	return &DashboardController{
		dashboardSvc: services.NewDashboardService(),
	}
}

func (c *DashboardController) Index(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	summary, err := c.dashboardSvc.GetSummary(user.ID, time.Now())
	if err != nil {
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memuat ringkasan dasbor", nil)
	}
	return responses.Success(ctx, http.StatusOK, summary)
}
