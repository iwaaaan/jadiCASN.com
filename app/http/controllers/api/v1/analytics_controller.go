package v1

import (
	"net/http"

	contractshttp "github.com/goravel/framework/contracts/http"

	"goravel/app/http/middleware"
	"goravel/app/http/responses"
	"goravel/app/services"
)

type AnalyticsController struct {
	analyticsSvc *services.AnalyticsService
}

func NewAnalyticsController() *AnalyticsController {
	return &AnalyticsController{
		analyticsSvc: services.NewAnalyticsService(),
	}
}

func (c *AnalyticsController) Show(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	scope := ctx.Request().Query("scope", "all")
	officialOnly := ctx.Request().Query("official_only", "false") == "true"

	res, err := c.analyticsSvc.GetLearningAnalytics(user.ID, scope, officialOnly)
	if err != nil {
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memuat analisis hasil belajar", nil)
	}
	return responses.Success(ctx, http.StatusOK, res)
}
