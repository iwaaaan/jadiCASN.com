package v1

import (
	"encoding/json"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	contractshttp "github.com/goravel/framework/contracts/http"

	"goravel/app/facades"
	"goravel/app/http/responses"
	"goravel/app/models"
)

var (
	scriptTagRe  = regexp.MustCompile(`(?is)<script[^>]*>.*?</script>`)
	fracLineRe   = regexp.MustCompile(`(?i)class="frac-line"[^>]*>`)
	multiBlankRe = regexp.MustCompile(`\n[ \t]*\n+`)
	tableBlockRe = regexp.MustCompile(`(?is)<table\b.*?</table>`)
	tagGapRe     = regexp.MustCompile(`>\s+<`)
)

func sanitizeQuestionHTML(raw string) string {
	s := scriptTagRe.ReplaceAllString(raw, "")
	s = fracLineRe.ReplaceAllString(s, "")
	s = strings.ReplaceAll(s, "\r\n", "\n")
	s = strings.ReplaceAll(s, "\r", "\n")
	s = multiBlankRe.ReplaceAllString(s, "\n")
	s = tableBlockRe.ReplaceAllStringFunc(s, func(tbl string) string {
		return tagGapRe.ReplaceAllString(tbl, "><")
	})
	return strings.TrimSpace(s)
}

func parseJSONStringList(raw string) []string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" || trimmed == "null" {
		return []string{}
	}
	var out []string
	if err := json.Unmarshal([]byte(trimmed), &out); err != nil {
		return []string{}
	}
	return out
}

type AdminQuestionReportController struct{}

func NewAdminQuestionReportController() *AdminQuestionReportController {
	return &AdminQuestionReportController{}
}

func (c *AdminQuestionReportController) ListReports(ctx contractshttp.Context) contractshttp.Response {
	status := strings.ToLower(strings.TrimSpace(ctx.Request().Query("status", "all")))
	q := strings.ToLower(strings.TrimSpace(ctx.Request().Query("q", "")))
	page, _ := strconv.Atoi(ctx.Request().Query("page", "1"))
	if page < 1 {
		page = 1
	}
	perPage, _ := strconv.Atoi(ctx.Request().Query("per_page", "20"))
	if perPage < 1 || perPage > 100 {
		perPage = 20
	}

	query := facades.Orm().Query().Model(&models.QuestionReport{})
	if status == "open" || status == "resolved" || status == "dismissed" {
		query = query.Where("status = ?", status)
	}
	if q != "" {
		like := "%" + q + "%"
		query = query.Where("(LOWER(notes) LIKE ? OR LOWER(reason) LIKE ?)", like, like)
	}

	total, err := query.Count()
	if err != nil {
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal menghitung laporan soal", nil)
	}

	var reports []models.QuestionReport
	if err := query.Order("CASE WHEN status = 'open' THEN 0 ELSE 1 END ASC, id DESC").
		Offset((page - 1) * perPage).
		Limit(perPage).
		Find(&reports); err != nil {
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memuat laporan soal", nil)
	}

	userIDs := make([]uint, 0, len(reports))
	questionIDs := make([]uint, 0, len(reports))
	for _, r := range reports {
		userIDs = append(userIDs, r.UserID)
		questionIDs = append(questionIDs, r.QuestionID)
	}

	userMap := make(map[uint]models.User)
	if len(userIDs) > 0 {
		var users []models.User
		if err := facades.Orm().Query().Where("id IN ?", userIDs).Find(&users); err == nil {
			for _, u := range users {
				userMap[u.ID] = u
			}
		}
	}

	questionMap := make(map[uint]models.Question)
	optionsMap := make(map[uint][]models.QuestionOption)
	if len(questionIDs) > 0 {
		var questions []models.Question
		if err := facades.Orm().Query().Where("id IN ?", questionIDs).Find(&questions); err == nil {
			for _, qItem := range questions {
				questionMap[qItem.ID] = qItem
			}
		}
		var opts []models.QuestionOption
		if err := facades.Orm().Query().Where("question_id IN ?", questionIDs).Order("option_key ASC").Find(&opts); err == nil {
			for _, opt := range opts {
				optionsMap[opt.QuestionID] = append(optionsMap[opt.QuestionID], opt)
			}
		}
	}

	items := make([]map[string]any, 0, len(reports))
	for _, r := range reports {
		reporter := userMap[r.UserID]
		qItem := questionMap[r.QuestionID]
		opts := optionsMap[r.QuestionID]

		serializedOpts := make([]map[string]any, 0, len(opts))
		for _, opt := range opts {
			serializedOpts = append(serializedOpts, map[string]any{
				"key":          opt.OptionKey,
				"text":         opt.OptionText,
				"images":       parseJSONStringList(opt.OptionImages),
				"score_weight": opt.ScoreWeight,
			})
		}

		items = append(items, map[string]any{
			"id":          r.ID,
			"question_id": r.QuestionID,
			"reason":      r.Reason,
			"notes":       r.Notes,
			"status":      r.Status,
			"created_at":  r.CreatedAt,
			"updated_at":  r.UpdatedAt,
			"reporter": map[string]any{
				"id":    reporter.ID,
				"name":  reporter.Name,
				"email": reporter.Email,
			},
			"question": map[string]any{
				"id":                qItem.ID,
				"subtest":           qItem.Subtest,
				"question_text":     qItem.QuestionText,
				"question_images":   parseJSONStringList(qItem.QuestionImages),
				"explanation_text":  qItem.ExplanationText,
				"has_image_warning": qItem.HasImageWarning,
				"options":           serializedOpts,
			},
		})
	}

	totalAll, _ := facades.Orm().Query().Model(&models.QuestionReport{}).Count()
	openCount, _ := facades.Orm().Query().Model(&models.QuestionReport{}).Where("status = ?", "open").Count()
	resolvedCount, _ := facades.Orm().Query().Model(&models.QuestionReport{}).Where("status = ?", "resolved").Count()
	dismissedCount, _ := facades.Orm().Query().Model(&models.QuestionReport{}).Where("status = ?", "dismissed").Count()

	return responses.Success(ctx, http.StatusOK, map[string]any{
		"reports":  items,
		"total":    total,
		"page":     page,
		"per_page": perPage,
		"stats": map[string]any{
			"total":     totalAll,
			"open":      openCount,
			"resolved":  resolvedCount,
			"dismissed": dismissedCount,
		},
	})
}

func (c *AdminQuestionReportController) UpdateReportStatus(ctx contractshttp.Context) contractshttp.Response {
	id, err := strconv.ParseUint(ctx.Request().Route("id"), 10, 64)
	if err != nil || id == 0 {
		return responses.Error(ctx, http.StatusBadRequest, "INVALID_ID", "ID laporan tidak valid", nil)
	}

	var in struct {
		Status string `json:"status"`
	}
	if err := ctx.Request().Bind(&in); err != nil {
		return responses.Error(ctx, http.StatusBadRequest, "INVALID_JSON", "Format JSON tidak valid", nil)
	}
	st := strings.ToLower(strings.TrimSpace(in.Status))
	if st != "open" && st != "resolved" && st != "dismissed" {
		return responses.Error(ctx, http.StatusUnprocessableEntity, "VALIDATION_ERROR", "Status harus open, resolved, atau dismissed", nil)
	}

	var report models.QuestionReport
	if err := facades.Orm().Query().Where("id = ?", id).First(&report); err != nil || report.ID == 0 {
		return responses.Error(ctx, http.StatusNotFound, "NOT_FOUND", "Laporan soal tidak ditemukan", nil)
	}

	now := time.Now()
	if _, err := facades.Orm().Query().Model(&models.QuestionReport{}).Where("id = ?", report.ID).Update(map[string]any{
		"status":     st,
		"updated_at": now,
	}); err != nil {
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memperbarui status laporan", nil)
	}
	report.Status = st
	report.UpdatedAt = now
	return responses.Success(ctx, http.StatusOK, report)
}

func (c *AdminQuestionReportController) UpdateQuestion(ctx contractshttp.Context) contractshttp.Response {
	id, err := strconv.ParseUint(ctx.Request().Route("id"), 10, 64)
	if err != nil || id == 0 {
		return responses.Error(ctx, http.StatusBadRequest, "INVALID_ID", "ID soal tidak valid", nil)
	}

	var in struct {
		Subtest         string `json:"subtest"`
		QuestionText    string `json:"question_text"`
		ExplanationText string `json:"explanation_text"`
		ResolveReports  bool   `json:"resolve_reports"`
		Options         []struct {
			Key         string `json:"key"`
			Text        string `json:"text"`
			ScoreWeight int    `json:"score_weight"`
		} `json:"options"`
	}
	if err := ctx.Request().Bind(&in); err != nil {
		return responses.Error(ctx, http.StatusBadRequest, "INVALID_JSON", "Format JSON tidak valid", nil)
	}

	var q models.Question
	if err := facades.Orm().Query().Where("id = ?", id).First(&q); err != nil || q.ID == 0 {
		return responses.Error(ctx, http.StatusNotFound, "NOT_FOUND", "Soal tidak ditemukan", nil)
	}

	cleanQText := sanitizeQuestionHTML(in.QuestionText)
	if cleanQText == "" {
		return responses.Error(ctx, http.StatusUnprocessableEntity, "VALIDATION_ERROR", "Teks soal tidak boleh kosong", nil)
	}
	cleanExp := sanitizeQuestionHTML(in.ExplanationText)

	subtest := strings.ToUpper(strings.TrimSpace(in.Subtest))
	if subtest != "TWK" && subtest != "TIU" && subtest != "TKP" {
		subtest = q.Subtest
	}

	now := time.Now()
	if _, err := facades.Orm().Query().Model(&models.Question{}).Where("id = ?", q.ID).Update(map[string]any{
		"subtest":          subtest,
		"question_text":    cleanQText,
		"explanation_text": cleanExp,
		"updated_at":       now,
	}); err != nil {
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memperbarui soal", nil)
	}

	for _, opt := range in.Options {
		key := strings.ToUpper(strings.TrimSpace(opt.Key))
		if key != "A" && key != "B" && key != "C" && key != "D" && key != "E" {
			continue
		}
		weight := opt.ScoreWeight
		if weight < 0 {
			weight = 0
		}
		if weight > 5 {
			weight = 5
		}
		_, _ = facades.Orm().Query().Model(&models.QuestionOption{}).
			Where("question_id = ? AND option_key = ?", q.ID, key).
			Update(map[string]any{
				"option_text":  sanitizeQuestionHTML(opt.Text),
				"score_weight": weight,
			})
	}

	if in.ResolveReports {
		_, _ = facades.Orm().Query().Model(&models.QuestionReport{}).
			Where("question_id = ? AND status = ?", q.ID, "open").
			Update(map[string]any{
				"status":     "resolved",
				"updated_at": now,
			})
	}

	return responses.Success(ctx, http.StatusOK, map[string]any{
		"id":               q.ID,
		"subtest":          subtest,
		"question_text":    cleanQText,
		"explanation_text": cleanExp,
		"resolved_reports": in.ResolveReports,
	})
}
