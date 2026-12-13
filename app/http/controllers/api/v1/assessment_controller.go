package v1

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"time"

	contractshttp "github.com/goravel/framework/contracts/http"

	"goravel/app/http/middleware"
	"goravel/app/http/responses"
	"goravel/app/services"
)

type AssessmentController struct {
	assessmentSvc *services.AssessmentService
}

func NewAssessmentController() *AssessmentController {
	return &AssessmentController{
		assessmentSvc: services.NewAssessmentService(),
	}
}

func (c *AssessmentController) TodayDailyQuiz(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	quiz, err := c.assessmentSvc.GetOrGenerateDailyQuiz(user.ID, time.Now())
	if err != nil {
		if errors.Is(err, services.ErrEmptyQuestionBank) {
			return responses.Error(ctx, http.StatusServiceUnavailable, "EMPTY_QUESTION_BANK", err.Error(), nil)
		}
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memuat kuis harian", nil)
	}
	return responses.Success(ctx, http.StatusOK, quiz)
}

func (c *AssessmentController) TodayDailyQuizzes(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	quizzes, err := c.assessmentSvc.GetOrGenerateDailyQuizSet(user.ID, time.Now())
	if err != nil {
		if errors.Is(err, services.ErrEmptyQuestionBank) {
			return responses.Error(ctx, http.StatusServiceUnavailable, "EMPTY_QUESTION_BANK", err.Error(), nil)
		}
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memuat daftar kuis harian", nil)
	}
	return responses.Success(ctx, http.StatusOK, quizzes)
}

func (c *AssessmentController) ListTryouts(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	items, err := c.assessmentSvc.ListTryouts(user.ID, time.Now())
	if err != nil {
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memuat katalog tryout", nil)
	}
	return responses.Success(ctx, http.StatusOK, items)
}

func (c *AssessmentController) GetTryoutDetail(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	slug := strings.TrimSpace(ctx.Request().Route("slug"))
	item, history, err := c.assessmentSvc.GetTryoutDetail(slug, user.ID, time.Now())
	if err != nil {
		if errors.Is(err, services.ErrAssessmentNotFound) {
			return responses.Error(ctx, http.StatusNotFound, "NOT_FOUND", err.Error(), nil)
		}
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memuat detail tryout", nil)
	}
	return responses.Success(ctx, http.StatusOK, map[string]any{
		"assessment": item,
		"attempts":   history,
	})
}

func (c *AssessmentController) StartAttempt(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	slug := strings.TrimSpace(ctx.Request().Route("slug"))
	session, err := c.assessmentSvc.StartOrResumeAttempt(user.ID, slug, time.Now())
	if err != nil {
		if errors.Is(err, services.ErrAssessmentNotFound) {
			return responses.Error(ctx, http.StatusNotFound, "NOT_FOUND", err.Error(), nil)
		}
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memulai sesi ujian", nil)
	}
	return responses.Success(ctx, http.StatusOK, session)
}

func (c *AssessmentController) GetAttempt(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	uuid := strings.TrimSpace(ctx.Request().Route("uuid"))
	session, err := c.assessmentSvc.GetAttemptSession(user.ID, uuid, time.Now())
	if err != nil {
		if errors.Is(err, services.ErrAttemptNotFound) {
			return responses.Error(ctx, http.StatusNotFound, "NOT_FOUND", err.Error(), nil)
		}
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memuat sesi ujian", nil)
	}
	return responses.Success(ctx, http.StatusOK, session)
}

type batchAnswersPayload struct {
	Answers []services.AnswerPatchItem `json:"answers"`
}

func (c *AssessmentController) BatchSaveAnswers(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	uuid := strings.TrimSpace(ctx.Request().Route("uuid"))

	// Support either raw JSON array [...] or {"answers": [...]} without consuming body twice
	var rawBody []byte
	if orig := ctx.Request().Origin(); orig != nil && orig.Body != nil {
		b, readErr := io.ReadAll(io.LimitReader(orig.Body, 2*1024*1024))
		if readErr != nil {
			return responses.Error(ctx, http.StatusBadRequest, "INVALID_JSON", "Gagal membaca payload jawaban", nil)
		}
		rawBody = bytes.TrimSpace(b)
	}
	if len(rawBody) == 0 {
		return responses.Error(ctx, http.StatusBadRequest, "INVALID_JSON", "Payload jawaban kosong", nil)
	}

	var items []services.AnswerPatchItem
	if rawBody[0] == '[' {
		if err := json.Unmarshal(rawBody, &items); err != nil {
			return responses.Error(ctx, http.StatusBadRequest, "INVALID_JSON", "Format array jawaban tidak valid", nil)
		}
	} else {
		var wrapped batchAnswersPayload
		if err := json.Unmarshal(rawBody, &wrapped); err != nil || wrapped.Answers == nil {
			return responses.Error(ctx, http.StatusBadRequest, "INVALID_JSON", "Format payload jawaban tidak valid", nil)
		}
		items = wrapped.Answers
	}

	now := time.Now()
	savedCount, err := c.assessmentSvc.BatchUpsertAnswers(user.ID, uuid, items, now)
	if err != nil {
		switch {
		case errors.Is(err, services.ErrAttemptNotFound):
			return responses.Error(ctx, http.StatusNotFound, "NOT_FOUND", err.Error(), nil)
		case errors.Is(err, services.ErrAttemptExpired):
			return responses.Error(ctx, http.StatusConflict, "ATTEMPT_EXPIRED", err.Error(), nil)
		case errors.Is(err, services.ErrValidationFailed):
			return responses.Error(ctx, http.StatusUnprocessableEntity, "VALIDATION_ERROR", err.Error(), nil)
		default:
			return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal menyimpan jawaban", nil)
		}
	}

	return responses.Success(ctx, http.StatusOK, map[string]any{
		"saved_count": savedCount,
		"server_now":  now,
	})
}

func (c *AssessmentController) SubmitAttempt(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	uuid := strings.TrimSpace(ctx.Request().Route("uuid"))
	summary, err := c.assessmentSvc.FinalizeAttempt(user.ID, uuid, time.Now())
	if err != nil {
		if errors.Is(err, services.ErrAttemptNotFound) {
			return responses.Error(ctx, http.StatusNotFound, "NOT_FOUND", err.Error(), nil)
		}
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal menyelesaikan ujian", nil)
	}
	return responses.Success(ctx, http.StatusOK, summary)
}

func (c *AssessmentController) GetAttemptReview(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	uuid := strings.TrimSpace(ctx.Request().Route("uuid"))
	review, err := c.assessmentSvc.GetAttemptReview(user.ID, uuid, time.Now())
	if err != nil {
		switch {
		case errors.Is(err, services.ErrAttemptNotFound):
			return responses.Error(ctx, http.StatusNotFound, "NOT_FOUND", err.Error(), nil)
		case errors.Is(err, services.ErrAttemptNotCompleted):
			return responses.Error(ctx, http.StatusForbidden, "ATTEMPT_IN_PROGRESS", err.Error(), nil)
		default:
			return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memuat pembahasan", nil)
		}
	}
	return responses.Success(ctx, http.StatusOK, review)
}

func (c *AssessmentController) ListHistory(ctx contractshttp.Context) contractshttp.Response {
	user := middleware.CurrentUser(ctx)
	if user == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	filter := services.HistoryFilter{
		Mode:    strings.TrimSpace(ctx.Request().Query("mode", "")),
		Page:    ctx.Request().QueryInt("page", 1),
		PerPage: ctx.Request().QueryInt("per_page", 20),
	}
	if officialParam := strings.TrimSpace(ctx.Request().Query("official", "")); officialParam != "" {
		val := officialParam == "true" || officialParam == "1"
		filter.OfficialOnly = &val
	}

	res, err := c.assessmentSvc.ListHistory(user.ID, filter, time.Now())
	if err != nil {
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memuat riwayat latihan", nil)
	}
	return responses.Success(ctx, http.StatusOK, res)
}
