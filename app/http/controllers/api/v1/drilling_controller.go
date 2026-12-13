package v1

import (
	"errors"
	"net/http"

	contractshttp "github.com/goravel/framework/contracts/http"

	"goravel/app/http/middleware"
	"goravel/app/http/responses"
	"goravel/app/services"
)

type DrillingController struct {
	drillingSvc *services.DrillingService
}

func NewDrillingController() *DrillingController {
	return &DrillingController{
		drillingSvc: services.NewDrillingService(),
	}
}

func (c *DrillingController) Topics(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	res, err := c.drillingSvc.GetTopicsAndHistory(user.ID)
	if err != nil {
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memuat topik drilling", nil)
	}
	return responses.Success(ctx, http.StatusOK, res)
}

func (c *DrillingController) CreateSession(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	var req services.CreateDrillingInput
	if err := ctx.Request().Bind(&req); err != nil {
		return responses.Error(ctx, http.StatusBadRequest, "VALIDATION_ERROR", "Format permintaan tidak valid", nil)
	}

	detail, err := c.drillingSvc.CreateSession(user.ID, req)
	if err != nil {
		return handleDrillingError(ctx, err, "Gagal membuat sesi drilling")
	}
	return responses.Success(ctx, http.StatusCreated, detail)
}

func (c *DrillingController) GetSession(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	uuid := ctx.Request().Route("uuid")
	detail, err := c.drillingSvc.GetSession(user.ID, uuid)
	if err != nil {
		return handleDrillingError(ctx, err, "Gagal memuat sesi drilling")
	}
	return responses.Success(ctx, http.StatusOK, detail)
}

func (c *DrillingController) SaveAnswers(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	var req struct {
		Answers []services.DrillingAnswerInput `json:"answers"`
	}
	if err := ctx.Request().Bind(&req); err != nil {
		return responses.Error(ctx, http.StatusBadRequest, "VALIDATION_ERROR", "Format jawaban tidak valid", nil)
	}

	uuid := ctx.Request().Route("uuid")
	if err := c.drillingSvc.SaveAnswers(user.ID, uuid, req.Answers); err != nil {
		return handleDrillingError(ctx, err, "Gagal menyimpan jawaban drilling")
	}
	return responses.Success(ctx, http.StatusOK, map[string]any{"saved": true})
}

func (c *DrillingController) SubmitSession(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	uuid := ctx.Request().Route("uuid")
	review, err := c.drillingSvc.SubmitSession(user.ID, uuid)
	if err != nil {
		return handleDrillingError(ctx, err, "Gagal mengumpulkan sesi drilling")
	}
	return responses.Success(ctx, http.StatusOK, review)
}

func (c *DrillingController) ReviewSession(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	uuid := ctx.Request().Route("uuid")
	review, err := c.drillingSvc.GetReview(user.ID, uuid)
	if err != nil {
		return handleDrillingError(ctx, err, "Gagal memuat pembahasan drilling")
	}
	return responses.Success(ctx, http.StatusOK, review)
}

func handleDrillingError(ctx contractshttp.Context, err error, fallback string) contractshttp.Response {
	switch {
	case errors.Is(err, services.ErrDrillingNotFound):
		return responses.Error(ctx, http.StatusNotFound, "DRILLING_NOT_FOUND", err.Error(), nil)
	case errors.Is(err, services.ErrDrillingForbidden):
		return responses.Error(ctx, http.StatusForbidden, "FORBIDDEN", err.Error(), nil)
	case errors.Is(err, services.ErrDrillingCompleted):
		return responses.Error(ctx, http.StatusConflict, "DRILLING_COMPLETED", err.Error(), nil)
	case errors.Is(err, services.ErrDrillingInvalidInput):
		return responses.Error(ctx, http.StatusUnprocessableEntity, "VALIDATION_ERROR", err.Error(), nil)
	case errors.Is(err, services.ErrDrillingNoQuestions):
		return responses.Error(ctx, http.StatusUnprocessableEntity, "NO_QUESTIONS_AVAILABLE", err.Error(), nil)
	default:
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", fallback, nil)
	}
}
