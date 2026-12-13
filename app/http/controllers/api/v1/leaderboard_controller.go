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

type LeaderboardController struct {
	leaderboardSvc *services.LeaderboardService
}

func NewLeaderboardController() *LeaderboardController {
	return &LeaderboardController{
		leaderboardSvc: services.NewLeaderboardService(),
	}
}

func (c *LeaderboardController) Show(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	slug := strings.TrimSpace(ctx.Request().Route("slug"))
	page := ctx.Request().QueryInt("page", 1)
	perPage := ctx.Request().QueryInt("per_page", 50)

	res, err := c.leaderboardSvc.GetGlobalLeaderboard(slug, user.ID, page, perPage)
	if err != nil {
		if errors.Is(err, services.ErrAssessmentNotFound) {
			return responses.Error(ctx, http.StatusNotFound, "NOT_FOUND", err.Error(), nil)
		}
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memuat papan peringkat", nil)
	}
	return responses.Success(ctx, http.StatusOK, res)
}
