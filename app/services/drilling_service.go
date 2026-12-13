package services

import (
	"encoding/json"
	"errors"
	"fmt"
	"math/rand"
	"strings"
	"time"

	"github.com/goravel/framework/contracts/database/orm"

	"goravel/app/facades"
	"goravel/app/models"
)

var (
	ErrDrillingNotFound     = errors.New("sesi drilling tidak ditemukan")
	ErrDrillingForbidden    = errors.New("anda tidak memiliki akses ke sesi drilling ini")
	ErrDrillingCompleted    = errors.New("sesi drilling sudah selesai dikumpulkan")
	ErrDrillingInvalidInput = errors.New("parameter drilling tidak valid")
	ErrDrillingNoQuestions  = errors.New("belum ada soal tersedia untuk filter yang dipilih")
)

type CreateDrillingInput struct {
	Subtest         string `json:"subtest"`
	Category        string `json:"category"`
	SourceMode      string `json:"source_mode"`
	QuestionCount   int    `json:"question_count"`
	DurationMinutes int    `json:"duration_minutes"`
}

type DrillingAnswerInput struct {
	QuestionID     uint    `json:"question_id"`
	SelectedOption *string `json:"selected_option"`
	IsMarkedDoubt  *bool   `json:"is_marked_doubt"`
}

type DrillingTopicStat struct {
	Subtest  string `json:"subtest"`
	Category string `json:"category"`
	Count    int    `json:"count"`
}

type DrillingSessionSummary struct {
	UUID            string     `json:"uuid"`
	Subtest         string     `json:"subtest"`
	Category        string     `json:"category"`
	SourceMode      string     `json:"source_mode"`
	QuestionCount   int        `json:"question_count"`
	DurationSeconds int        `json:"duration_seconds"`
	Status          string     `json:"status"`
	StartedAt       time.Time  `json:"started_at"`
	ExpiresAt       time.Time  `json:"expires_at"`
	SubmittedAt     *time.Time `json:"submitted_at,omitempty"`
	CorrectCount    int        `json:"correct_count"`
	TotalScore      int        `json:"total_score"`
	MaxScore        int        `json:"max_score"`
}

type DrillingTopicsResponse struct {
	TotalQuestions int                      `json:"total_questions"`
	SubtestCounts  map[string]int           `json:"subtest_counts"`
	Topics         []DrillingTopicStat      `json:"topics"`
	RecentSessions []DrillingSessionSummary `json:"recent_sessions"`
}

type DrillingQuestionOption struct {
	Key    string   `json:"key"`
	Text   string   `json:"text"`
	Images []string `json:"images"`
}

type DrillingQuestionPayload struct {
	ItemID         uint                     `json:"item_id"`
	QuestionID     uint                     `json:"question_id"`
	SortOrder      int                      `json:"sort_order"`
	Subtest        string                   `json:"subtest"`
	Category       string                   `json:"category"`
	QuestionText   string                   `json:"question_text"`
	QuestionImages []string                 `json:"question_images"`
	Options        []DrillingQuestionOption `json:"options"`
	SelectedOption *string                  `json:"selected_option"`
	IsMarkedDoubt  bool                     `json:"is_marked_doubt"`
}

type DrillingSessionDetail struct {
	Session          DrillingSessionSummary    `json:"session"`
	ServerTime       time.Time                 `json:"server_time"`
	RemainingSeconds int                       `json:"remaining_seconds"`
	Questions        []DrillingQuestionPayload `json:"questions"`
}

type DrillingReviewOption struct {
	Key         string   `json:"key"`
	Text        string   `json:"text"`
	Images      []string `json:"images"`
	ScoreWeight int      `json:"score_weight"`
	IsCorrect   bool     `json:"is_correct"`
}

type DrillingReviewItem struct {
	SortOrder         int                    `json:"sort_order"`
	QuestionID        uint                   `json:"question_id"`
	Subtest           string                 `json:"subtest"`
	Category          string                 `json:"category"`
	QuestionText      string                 `json:"question_text"`
	QuestionImages    []string               `json:"question_images"`
	Options           []DrillingReviewOption `json:"options"`
	SelectedOption    *string                `json:"selected_option"`
	IsMarkedDoubt     bool                   `json:"is_marked_doubt"`
	IsCorrect         bool                   `json:"is_correct"`
	ScoreEarned       int                    `json:"score_earned"`
	ExplanationText   string                 `json:"explanation_text"`
	ExplanationImages []string               `json:"explanation_images"`
}

type DrillingCategoryStat struct {
	Category    string `json:"category"`
	Subtest     string `json:"subtest"`
	Total       int    `json:"total"`
	Correct     int    `json:"correct"`
	Answered    int    `json:"answered"`
	ScoreEarned int    `json:"score_earned"`
	MaxScore    int    `json:"max_score"`
}

type DrillingReviewResponse struct {
	Session           DrillingSessionSummary `json:"session"`
	AnsweredCount     int                    `json:"answered_count"`
	CategoryBreakdown []DrillingCategoryStat `json:"category_breakdown"`
	Items             []DrillingReviewItem   `json:"items"`
}

type DrillingService struct{}

func NewDrillingService() *DrillingService {
	return &DrillingService{}
}

func (s *DrillingService) GetTopicsAndHistory(userID uint) (*DrillingTopicsResponse, error) {
	type rawTopicRow struct {
		Subtest  string `gorm:"column:subtest"`
		Category string `gorm:"column:category"`
		Cnt      int    `gorm:"column:cnt"`
	}
	var rows []rawTopicRow
	if err := facades.Orm().Query().Raw(`
		SELECT subtest, COALESCE(NULLIF(TRIM(category), ''), 'Umum') AS category, COUNT(*) AS cnt
		FROM questions
		GROUP BY subtest, COALESCE(NULLIF(TRIM(category), ''), 'Umum')
		ORDER BY subtest ASC, cnt DESC, category ASC
	`).Scan(&rows); err != nil {
		return nil, err
	}

	subtestCounts := map[string]int{"ALL": 0, "TWK": 0, "TIU": 0, "TKP": 0}
	topics := make([]DrillingTopicStat, 0, len(rows))
	total := 0
	for _, r := range rows {
		st := strings.ToUpper(strings.TrimSpace(r.Subtest))
		subtestCounts[st] += r.Cnt
		total += r.Cnt
		topics = append(topics, DrillingTopicStat{
			Subtest:  st,
			Category: r.Category,
			Count:    r.Cnt,
		})
	}
	subtestCounts["ALL"] = total

	var sessions []models.DrillingSession
	if err := facades.Orm().Query().
		Where("user_id = ?", userID).
		Order("created_at DESC").
		Limit(15).
		Find(&sessions); err != nil {
		return nil, err
	}

	recent := make([]DrillingSessionSummary, 0, len(sessions))
	for _, sess := range sessions {
		recent = append(recent, toDrillingSummary(sess))
	}

	return &DrillingTopicsResponse{
		TotalQuestions: total,
		SubtestCounts:  subtestCounts,
		Topics:         topics,
		RecentSessions: recent,
	}, nil
}

func (s *DrillingService) CreateSession(userID uint, input CreateDrillingInput) (*DrillingSessionDetail, error) {
	subtest := strings.ToUpper(strings.TrimSpace(input.Subtest))
	if subtest == "" {
		subtest = "ALL"
	}
	if subtest != "ALL" && subtest != "TWK" && subtest != "TIU" && subtest != "TKP" {
		return nil, fmt.Errorf("%w: subtes harus ALL, TWK, TIU, atau TKP", ErrDrillingInvalidInput)
	}

	category := strings.TrimSpace(input.Category)
	if strings.EqualFold(category, "ALL") || strings.EqualFold(category, "Semua") {
		category = ""
	}

	sourceMode := strings.ToLower(strings.TrimSpace(input.SourceMode))
	if sourceMode == "" {
		sourceMode = "random"
	}
	if sourceMode != "random" && sourceMode != "unseen_first" && sourceMode != "wrong_only" {
		return nil, fmt.Errorf("%w: mode sumber soal tidak valid", ErrDrillingInvalidInput)
	}

	qCount := input.QuestionCount
	if qCount < 5 || qCount > 100 {
		return nil, fmt.Errorf("%w: jumlah soal harus antara 5 sampai 100", ErrDrillingInvalidInput)
	}

	durMin := input.DurationMinutes
	if durMin < 1 || durMin > 120 {
		return nil, fmt.Errorf("%w: durasi latihan harus antara 1 sampai 120 menit", ErrDrillingInvalidInput)
	}

	questionIDs, err := s.selectQuestionIDs(userID, subtest, category, sourceMode, qCount)
	if err != nil {
		return nil, err
	}
	if len(questionIDs) == 0 {
		if sourceMode == "wrong_only" {
			return nil, fmt.Errorf("%w: belum ada soal yang pernah salah pada filter ini", ErrDrillingNoQuestions)
		}
		return nil, ErrDrillingNoQuestions
	}

	var questions []models.Question
	if err := facades.Orm().Query().
		Where("id IN ?", questionIDs).
		With("Options").
		Find(&questions); err != nil {
		return nil, err
	}

	qMap := make(map[uint]models.Question, len(questions))
	maxScore := 0
	for _, q := range questions {
		qMap[q.ID] = q
		maxScore += maxQuestionWeight(q.Options)
	}

	uid, err := NewUUIDv4()
	if err != nil {
		return nil, err
	}

	now := time.Now().UTC()
	durSec := durMin * 60
	expiresAt := now.Add(time.Duration(durSec) * time.Second)

	sess := models.DrillingSession{
		UUID:            uid,
		UserID:          userID,
		Subtest:         subtest,
		Category:        category,
		SourceMode:      sourceMode,
		QuestionCount:   len(questionIDs),
		DurationSeconds: durSec,
		Status:          "in_progress",
		StartedAt:       now,
		ExpiresAt:       expiresAt,
		MaxScore:        maxScore,
		CreatedAt:       now,
		UpdatedAt:       now,
	}

	if err := facades.Orm().Transaction(func(tx orm.Query) error {
		if err := tx.Create(&sess); err != nil {
			return err
		}
		for idx, qID := range questionIDs {
			item := models.DrillingItem{
				DrillingSessionID: sess.ID,
				QuestionID:        qID,
				SortOrder:         idx + 1,
				IsMarkedDoubt:     false,
				IsCorrect:         false,
				ScoreEarned:       0,
			}
			if err := tx.Create(&item); err != nil {
				return err
			}
		}
		return nil
	}); err != nil {
		return nil, err
	}

	return s.GetSession(userID, uid)
}

func (s *DrillingService) selectQuestionIDs(userID uint, subtest, category, sourceMode string, limit int) ([]uint, error) {
	whereParts := []string{"1=1"}
	args := []any{}
	if subtest != "ALL" {
		whereParts = append(whereParts, "q.subtest = ?")
		args = append(args, subtest)
	}
	if category != "" {
		if category == "Umum" {
			whereParts = append(whereParts, "(q.category = 'Umum' OR TRIM(q.category) = '')")
		} else {
			whereParts = append(whereParts, "q.category = ?")
			args = append(args, category)
		}
	}
	whereSQL := strings.Join(whereParts, " AND ")

	type idRow struct {
		ID uint `gorm:"column:id"`
	}

	var rows []idRow
	switch sourceMode {
	case "wrong_only":
		query := fmt.Sprintf(`
			SELECT q.id
			FROM questions q
			WHERE %s
			  AND EXISTS (
				SELECT 1 FROM (
					SELECT aa.question_id, aa.score_earned
					FROM attempt_answers aa
					JOIN attempts a ON a.id = aa.attempt_id
					WHERE a.user_id = ? AND a.status = 'completed'
					UNION ALL
					SELECT di.question_id, di.score_earned
					FROM drilling_items di
					JOIN drilling_sessions ds ON ds.id = di.drilling_session_id
					WHERE ds.user_id = ? AND ds.status = 'completed'
				) hist
				WHERE hist.question_id = q.id AND hist.score_earned = 0
			  )
			ORDER BY RANDOM()
			LIMIT ?
		`, whereSQL)
		fullArgs := append([]any{}, args...)
		fullArgs = append(fullArgs, userID, userID, limit)
		if err := facades.Orm().Query().Raw(query, fullArgs...).Scan(&rows); err != nil {
			return nil, err
		}

	case "unseen_first":
		query := fmt.Sprintf(`
			SELECT q.id
			FROM questions q
			WHERE %s
			ORDER BY (
				CASE WHEN EXISTS (
					SELECT 1 FROM (
						SELECT aa.question_id
						FROM attempt_answers aa
						JOIN attempts a ON a.id = aa.attempt_id
						WHERE a.user_id = ?
						UNION ALL
						SELECT di.question_id
						FROM drilling_items di
						JOIN drilling_sessions ds ON ds.id = di.drilling_session_id
						WHERE ds.user_id = ?
					) seen
					WHERE seen.question_id = q.id
				) THEN 1 ELSE 0 END
			) ASC, RANDOM()
			LIMIT ?
		`, whereSQL)
		fullArgs := append([]any{}, args...)
		fullArgs = append(fullArgs, userID, userID, limit)
		if err := facades.Orm().Query().Raw(query, fullArgs...).Scan(&rows); err != nil {
			return nil, err
		}

	default:
		query := fmt.Sprintf(`
			SELECT q.id
			FROM questions q
			WHERE %s
			ORDER BY RANDOM()
			LIMIT ?
		`, whereSQL)
		fullArgs := append([]any{}, args...)
		fullArgs = append(fullArgs, limit)
		if err := facades.Orm().Query().Raw(query, fullArgs...).Scan(&rows); err != nil {
			return nil, err
		}
	}

	out := make([]uint, 0, len(rows))
	for _, r := range rows {
		out = append(out, r.ID)
	}
	// Shuffle unseen_first/wrong_only order in Go to ensure good mix when needed
	if sourceMode == "random" && len(out) > 1 {
		rand.Shuffle(len(out), func(i, j int) { out[i], out[j] = out[j], out[i] })
	}
	return out, nil
}

func (s *DrillingService) GetSession(userID uint, uuid string) (*DrillingSessionDetail, error) {
	sess, err := s.loadOwnedSession(userID, uuid)
	if err != nil {
		return nil, err
	}

	now := time.Now().UTC()
	if sess.Status == "in_progress" && now.After(sess.ExpiresAt) {
		if _, err := s.finalizeSession(sess, now); err != nil {
			return nil, err
		}
		sess, err = s.loadOwnedSession(userID, uuid)
		if err != nil {
			return nil, err
		}
	}

	var items []models.DrillingItem
	if err := facades.Orm().Query().
		Where("drilling_session_id = ?", sess.ID).
		Order("sort_order ASC").
		With("Question.Options").
		Find(&items); err != nil {
		return nil, err
	}

	qPayloads := make([]DrillingQuestionPayload, 0, len(items))
	for _, it := range items {
		opts := make([]DrillingQuestionOption, 0, len(it.Question.Options))
		for _, o := range it.Question.Options {
			opts = append(opts, DrillingQuestionOption{
				Key:    o.OptionKey,
				Text:   o.OptionText,
				Images: parseStringSliceJSON(o.OptionImages),
			})
		}
		cat := strings.TrimSpace(it.Question.Category)
		if cat == "" {
			cat = "Umum"
		}
		qPayloads = append(qPayloads, DrillingQuestionPayload{
			ItemID:         it.ID,
			QuestionID:     it.QuestionID,
			SortOrder:      it.SortOrder,
			Subtest:        it.Question.Subtest,
			Category:       cat,
			QuestionText:   it.Question.QuestionText,
			QuestionImages: parseStringSliceJSON(it.Question.QuestionImages),
			Options:        opts,
			SelectedOption: it.SelectedOption,
			IsMarkedDoubt:  it.IsMarkedDoubt,
		})
	}

	remaining := 0
	if sess.Status == "in_progress" {
		rem := int(sess.ExpiresAt.Sub(now).Seconds())
		if rem > 0 {
			remaining = rem
		}
	}

	return &DrillingSessionDetail{
		Session:          toDrillingSummary(*sess),
		ServerTime:       now,
		RemainingSeconds: remaining,
		Questions:        qPayloads,
	}, nil
}

func (s *DrillingService) SaveAnswers(userID uint, uuid string, answers []DrillingAnswerInput) error {
	sess, err := s.loadOwnedSession(userID, uuid)
	if err != nil {
		return err
	}
	if sess.Status == "completed" {
		return ErrDrillingCompleted
	}

	now := time.Now().UTC()
	if now.After(sess.ExpiresAt) {
		_, _ = s.finalizeSession(sess, now)
		return ErrDrillingCompleted
	}

	return facades.Orm().Transaction(func(tx orm.Query) error {
		for _, ans := range answers {
			if ans.QuestionID == 0 {
				continue
			}
			updates := map[string]any{}
			if ans.SelectedOption != nil {
				opt := strings.ToUpper(strings.TrimSpace(*ans.SelectedOption))
				if opt == "" {
					updates["selected_option"] = nil
					updates["answered_at"] = nil
				} else if opt == "A" || opt == "B" || opt == "C" || opt == "D" || opt == "E" {
					updates["selected_option"] = opt
					updates["answered_at"] = now
				} else {
					return fmt.Errorf("%w: opsi jawaban tidak valid (%s)", ErrDrillingInvalidInput, opt)
				}
			}
			if ans.IsMarkedDoubt != nil {
				updates["is_marked_doubt"] = *ans.IsMarkedDoubt
			}
			if len(updates) == 0 {
				continue
			}
			if _, err := tx.Model(&models.DrillingItem{}).
				Where("drilling_session_id = ? AND question_id = ?", sess.ID, ans.QuestionID).
				Update(updates); err != nil {
				return err
			}
		}
		_, err := tx.Model(&models.DrillingSession{}).Where("id = ?", sess.ID).Update(map[string]any{
			"updated_at": now,
		})
		return err
	})
}

func (s *DrillingService) SubmitSession(userID uint, uuid string) (*DrillingReviewResponse, error) {
	sess, err := s.loadOwnedSession(userID, uuid)
	if err != nil {
		return nil, err
	}
	if sess.Status != "completed" {
		if _, err := s.finalizeSession(sess, time.Now().UTC()); err != nil {
			return nil, err
		}
	}
	return s.GetReview(userID, uuid)
}

func (s *DrillingService) GetReview(userID uint, uuid string) (*DrillingReviewResponse, error) {
	sess, err := s.loadOwnedSession(userID, uuid)
	if err != nil {
		return nil, err
	}

	now := time.Now().UTC()
	if sess.Status == "in_progress" {
		if now.After(sess.ExpiresAt) {
			if _, err := s.finalizeSession(sess, now); err != nil {
				return nil, err
			}
			sess, err = s.loadOwnedSession(userID, uuid)
			if err != nil {
				return nil, err
			}
		} else {
			return nil, fmt.Errorf("%w: selesaikan sesi terlebih dahulu sebelum melihat pembahasan", ErrDrillingInvalidInput)
		}
	}

	var items []models.DrillingItem
	if err := facades.Orm().Query().
		Where("drilling_session_id = ?", sess.ID).
		Order("sort_order ASC").
		With("Question.Options").
		Find(&items); err != nil {
		return nil, err
	}

	reviewItems := make([]DrillingReviewItem, 0, len(items))
	catMap := make(map[string]*DrillingCategoryStat)
	catOrder := make([]string, 0)
	answeredCount := 0

	for _, it := range items {
		maxW := maxQuestionWeight(it.Question.Options)
		revOpts := make([]DrillingReviewOption, 0, len(it.Question.Options))
		for _, o := range it.Question.Options {
			revOpts = append(revOpts, DrillingReviewOption{
				Key:         o.OptionKey,
				Text:        o.OptionText,
				Images:      parseStringSliceJSON(o.OptionImages),
				ScoreWeight: o.ScoreWeight,
				IsCorrect:   o.ScoreWeight == maxW && maxW > 0,
			})
		}

		cat := strings.TrimSpace(it.Question.Category)
		if cat == "" {
			cat = "Umum"
		}
		isAnswered := it.SelectedOption != nil && strings.TrimSpace(*it.SelectedOption) != ""
		if isAnswered {
			answeredCount++
		}

		key := it.Question.Subtest + "::" + cat
		stat, ok := catMap[key]
		if !ok {
			stat = &DrillingCategoryStat{
				Category: cat,
				Subtest:  it.Question.Subtest,
			}
			catMap[key] = stat
			catOrder = append(catOrder, key)
		}
		stat.Total++
		if isAnswered {
			stat.Answered++
		}
		if it.IsCorrect {
			stat.Correct++
		}
		stat.ScoreEarned += it.ScoreEarned
		stat.MaxScore += maxW

		reviewItems = append(reviewItems, DrillingReviewItem{
			SortOrder:         it.SortOrder,
			QuestionID:        it.QuestionID,
			Subtest:           it.Question.Subtest,
			Category:          cat,
			QuestionText:      it.Question.QuestionText,
			QuestionImages:    parseStringSliceJSON(it.Question.QuestionImages),
			Options:           revOpts,
			SelectedOption:    it.SelectedOption,
			IsMarkedDoubt:     it.IsMarkedDoubt,
			IsCorrect:         it.IsCorrect,
			ScoreEarned:       it.ScoreEarned,
			ExplanationText:   it.Question.ExplanationText,
			ExplanationImages: parseStringSliceJSON(it.Question.ExplanationImages),
		})
	}

	breakdown := make([]DrillingCategoryStat, 0, len(catOrder))
	for _, k := range catOrder {
		breakdown = append(breakdown, *catMap[k])
	}

	return &DrillingReviewResponse{
		Session:           toDrillingSummary(*sess),
		AnsweredCount:     answeredCount,
		CategoryBreakdown: breakdown,
		Items:             reviewItems,
	}, nil
}

func (s *DrillingService) finalizeSession(sess *models.DrillingSession, now time.Time) (*models.DrillingSession, error) {
	if sess.Status == "completed" {
		return sess, nil
	}

	var items []models.DrillingItem
	if err := facades.Orm().Query().
		Where("drilling_session_id = ?", sess.ID).
		With("Question.Options").
		Find(&items); err != nil {
		return nil, err
	}

	correctCount := 0
	totalScore := 0
	maxScore := 0

	err := facades.Orm().Transaction(func(tx orm.Query) error {
		for _, it := range items {
			maxW := maxQuestionWeight(it.Question.Options)
			maxScore += maxW

			earned := 0
			isCorrect := false
			if it.SelectedOption != nil && strings.TrimSpace(*it.SelectedOption) != "" {
				sel := strings.ToUpper(strings.TrimSpace(*it.SelectedOption))
				for _, opt := range it.Question.Options {
					if strings.EqualFold(opt.OptionKey, sel) {
						earned = opt.ScoreWeight
						break
					}
				}
				if maxW > 0 && earned == maxW {
					isCorrect = true
				}
			}

			if isCorrect {
				correctCount++
			}
			totalScore += earned

			if _, err := tx.Model(&models.DrillingItem{}).
				Where("id = ?", it.ID).
				Update(map[string]any{
					"is_correct":   isCorrect,
					"score_earned": earned,
				}); err != nil {
				return err
			}
		}

		_, err := tx.Model(&models.DrillingSession{}).
			Where("id = ?", sess.ID).
			Update(map[string]any{
				"status":        "completed",
				"submitted_at":  now,
				"correct_count": correctCount,
				"total_score":   totalScore,
				"max_score":     maxScore,
				"updated_at":    now,
			})
		return err
	})
	if err != nil {
		return nil, err
	}

	sess.Status = "completed"
	sess.SubmittedAt = &now
	sess.CorrectCount = correctCount
	sess.TotalScore = totalScore
	sess.MaxScore = maxScore
	return sess, nil
}

func (s *DrillingService) loadOwnedSession(userID uint, uuid string) (*models.DrillingSession, error) {
	var sess models.DrillingSession
	if err := facades.Orm().Query().Where("uuid = ?", strings.TrimSpace(uuid)).First(&sess); err != nil {
		return nil, err
	}
	if sess.ID == 0 {
		return nil, ErrDrillingNotFound
	}
	if sess.UserID != userID {
		return nil, ErrDrillingForbidden
	}
	return &sess, nil
}

func toDrillingSummary(sess models.DrillingSession) DrillingSessionSummary {
	return DrillingSessionSummary{
		UUID:            sess.UUID,
		Subtest:         sess.Subtest,
		Category:        sess.Category,
		SourceMode:      sess.SourceMode,
		QuestionCount:   sess.QuestionCount,
		DurationSeconds: sess.DurationSeconds,
		Status:          sess.Status,
		StartedAt:       sess.StartedAt,
		ExpiresAt:       sess.ExpiresAt,
		SubmittedAt:     sess.SubmittedAt,
		CorrectCount:    sess.CorrectCount,
		TotalScore:      sess.TotalScore,
		MaxScore:        sess.MaxScore,
	}
}

func maxQuestionWeight(options []models.QuestionOption) int {
	maxW := 0
	for _, o := range options {
		if o.ScoreWeight > maxW {
			maxW = o.ScoreWeight
		}
	}
	if maxW == 0 {
		return 5
	}
	return maxW
}

func parseStringSliceJSON(raw string) []string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" || trimmed == "null" {
		return []string{}
	}
	var out []string
	if err := json.Unmarshal([]byte(trimmed), &out); err != nil {
		return []string{}
	}
	if out == nil {
		return []string{}
	}
	return out
}
