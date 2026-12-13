package v1

import (
	"errors"
	"net/http"

	contractshttp "github.com/goravel/framework/contracts/http"

	"goravel/app/http/middleware"
	"goravel/app/http/responses"
	"goravel/app/services"
)

type QuestionReportController struct {
	reportSvc *services.QuestionReportService
}

func NewQuestionReportController() *QuestionReportController {
	return &QuestionReportController{
		reportSvc: services.NewQuestionReportService(),
	}
}

func (c *QuestionReportController) Store(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	qID := ctx.Request().RouteInt("id")
	if qID <= 0 {
		return responses.Error(ctx, http.StatusNotFound, "NOT_FOUND", "Soal tidak ditemukan", nil)
	}

	var in services.CreateReportInput
	if err := ctx.Request().Bind(&in); err != nil {
		return responses.Error(ctx, http.StatusBadRequest, "INVALID_JSON", "Format payload laporan tidak valid", nil)
	}

	report, err := c.reportSvc.CreateReport(user.ID, uint(qID), in)
	if err != nil {
		switch {
		case errors.Is(err, services.ErrQuestionNotFound):
			return responses.Error(ctx, http.StatusNotFound, "NOT_FOUND", err.Error(), nil)
		case errors.Is(err, services.ErrValidationFailed):
			return responses.Error(ctx, http.StatusUnprocessableEntity, "VALIDATION_ERROR", err.Error(), nil)
		default:
			return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal menyimpan laporan soal", nil)
		}
	}

	return responses.Success(ctx, http.StatusCreated, report)
}
