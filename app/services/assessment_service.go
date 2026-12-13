package services

import (
	"errors"
	"fmt"
	"math"
	"strings"
	"time"

	"github.com/goravel/framework/contracts/database/orm"

	"goravel/app/facades"
	"goravel/app/models"
)

var (
	ErrEmptyQuestionBank   = errors.New("bank soal masih kosong, jalankan artisan import:questions terlebih dahulu")
	ErrAttemptNotFound     = errors.New("sesi ujian tidak ditemukan")
	ErrAttemptExpired      = errors.New("waktu ujian telah berakhir dan sesi otomatis diselesaikan")
	ErrAttemptNotCompleted = errors.New("pembahasan hanya dapat diakses setelah ujian diselesaikan")
)

func WIBLocation() *time.Location {
	loc, err := time.LoadLocation("Asia/Jakarta")
	if err != nil {
		return time.FixedZone("WIB", 7*3600)
	}
	return loc
}

type AssessmentService struct{}

func NewAssessmentService() *AssessmentService {
	return &AssessmentService{}
}

type AnswerPatchItem struct {
	QuestionID     uint    `json:"question_id"`
	SelectedOption *string `json:"selected_option"`
	IsDoubtful     bool    `json:"is_doubtful"`
}

type AssessmentCatalogItemDTO struct {
	ID                uint       `json:"id"`
	Slug              string     `json:"slug"`
	Title             string     `json:"title"`
	Mode              string     `json:"mode"`
	QuizDate          *string    `json:"quiz_date,omitempty"`
	DurationSeconds   int        `json:"duration_seconds"`
	QuestionCount     int        `json:"question_count"`
	PgTWK             int        `json:"pg_twk"`
	PgTIU             int        `json:"pg_tiu"`
	PgTKP             int        `json:"pg_tkp"`
	ActiveAttemptUUID *string    `json:"active_attempt_uuid,omitempty"`
	LastCompletedUUID *string    `json:"last_completed_uuid,omitempty"`
	OfficialScore     *int       `json:"official_score,omitempty"`
	OfficialPassedPG  *bool      `json:"official_passed_pg,omitempty"`
	AttemptCount      int        `json:"attempt_count"`
	LastAttemptAt     *time.Time `json:"last_attempt_at,omitempty"`
}

type AttemptSessionDTO struct {
	UUID            string                   `json:"uuid"`
	AssessmentSlug  string                   `json:"assessment_slug"`
	AssessmentTitle string                   `json:"assessment_title"`
	Mode            string                   `json:"mode"`
	Status          string                   `json:"status"`
	StartedAt       time.Time                `json:"started_at"`
	ExpiresAt       time.Time                `json:"expires_at"`
	ServerNow       time.Time                `json:"server_now"`
	DurationSeconds int                      `json:"duration_seconds"`
	Questions       []models.ExamQuestionDTO `json:"questions,omitempty"`
}

type AttemptSummaryDTO struct {
	UUID                string     `json:"uuid"`
	AssessmentSlug      string     `json:"assessment_slug"`
	AssessmentTitle     string     `json:"assessment_title"`
	Mode                string     `json:"mode"`
	Status              string     `json:"status"`
	IsOfficialRanking   bool       `json:"is_official_ranking"`
	StartedAt           time.Time  `json:"started_at"`
	ExpiresAt           time.Time  `json:"expires_at"`
	CompletedAt         *time.Time `json:"completed_at,omitempty"`
	DurationUsedSeconds int        `json:"duration_used_seconds"`
	ScoreTWK            int        `json:"score_twk"`
	ScoreTIU            int        `json:"score_tiu"`
	ScoreTKP            int        `json:"score_tkp"`
	ScoreTotal          int        `json:"score_total"`
	MaxScore            int        `json:"max_score"`
	PgTWK               int        `json:"pg_twk"`
	PgTIU               int        `json:"pg_tiu"`
	PgTKP               int        `json:"pg_tkp"`
	PassedPG            bool       `json:"passed_pg"`
}

type AttemptReviewResponse struct {
	Summary   AttemptSummaryDTO          `json:"summary"`
	Questions []models.ReviewQuestionDTO `json:"questions"`
}

// GetOrGenerateDailyQuiz fetches or lazily creates today's 10-question SKD daily quiz (WIB / UTC+7).
func (s *AssessmentService) GetOrGenerateDailyQuiz(userID uint, now time.Time) (*AssessmentCatalogItemDTO, error) {
	wibNow := now.In(WIBLocation())
	dateStr := wibNow.Format("2006-01-02")
	slug := "daily-quiz-" + dateStr

	var assessment models.Assessment
	if err := facades.Orm().Query().Where("quiz_date = ?", dateStr).First(&assessment); err != nil || assessment.ID == 0 {
		if genErr := s.generateDailyQuizForDate(dateStr, slug, wibNow); genErr != nil {
			return nil, genErr
		}
		if err := facades.Orm().Query().Where("quiz_date = ?", dateStr).First(&assessment); err != nil || assessment.ID == 0 {
			return nil, ErrAssessmentNotFound
		}
	}

	items, err := s.enrichAssessmentsForUser([]models.Assessment{assessment}, userID, now)
	if err != nil {
		return nil, err
	}
	return &items[0], nil
}

// GetOrGenerateDailyQuizSet returns today's 3 daily quizzes: SKD (mixed), TWK, and TIU.
func (s *AssessmentService) GetOrGenerateDailyQuizSet(userID uint, now time.Time) ([]AssessmentCatalogItemDTO, error) {
	mainQuiz, err := s.GetOrGenerateDailyQuiz(userID, now)
	if err != nil {
		return nil, err
	}
	twkQuiz, err := s.getOrGenerateSubtestDailyQuiz(userID, now, "TWK")
	if err != nil {
		return nil, err
	}
	tiuQuiz, err := s.getOrGenerateSubtestDailyQuiz(userID, now, "TIU")
	if err != nil {
		return nil, err
	}
	return []AssessmentCatalogItemDTO{*mainQuiz, *twkQuiz, *tiuQuiz}, nil
}

func (s *AssessmentService) getOrGenerateSubtestDailyQuiz(userID uint, now time.Time, subtest string) (*AssessmentCatalogItemDTO, error) {
	wibNow := now.In(WIBLocation())
	dateStr := wibNow.Format("2006-01-02")
	slug := fmt.Sprintf("daily-%s-%s", strings.ToLower(subtest), dateStr)

	var assessment models.Assessment
	if err := facades.Orm().Query().Where("slug = ?", slug).First(&assessment); err != nil || assessment.ID == 0 {
		var pool []models.Question
		if err := facades.Orm().Query().Select("id").Where("subtest = ?", subtest).Order("id asc").Find(&pool); err != nil {
			return nil, err
		}
		if len(pool) == 0 {
			return nil, ErrEmptyQuestionBank
		}

		dayOffset := wibNow.Year()*366 + wibNow.YearDay()
		salt := 13
		if subtest == "TIU" {
			salt = 29
		}
		start := (dayOffset * salt) % len(pool)
		picked := make([]uint, 0, 10)
		used := make(map[uint]bool)
		for i := 0; i < len(pool) && len(picked) < 10; i++ {
			qid := pool[(start+i)%len(pool)].ID
			if !used[qid] {
				used[qid] = true
				picked = append(picked, qid)
			}
		}

		title := fmt.Sprintf("Kuis Harian %s — %s", subtest, wibNow.Format("02 Jan 2006"))
		pgTWK, pgTIU := 0, 0
		if subtest == "TWK" {
			pgTWK = 30
		} else if subtest == "TIU" {
			pgTIU = 35
		}

		err := facades.Orm().Transaction(func(tx orm.Query) error {
			if _, execErr := tx.Exec(`
				INSERT INTO assessments (slug, title, mode, quiz_date, duration_seconds, question_count, pg_twk, pg_tiu, pg_tkp, is_published, created_at, updated_at)
				VALUES (?, ?, 'daily_quiz', NULL, 900, ?, ?, ?, 0, TRUE, NOW(), NOW())
				ON CONFLICT (slug) DO NOTHING
			`, slug, title, len(picked), pgTWK, pgTIU); execErr != nil {
				return execErr
			}

			var created models.Assessment
			if fErr := tx.Where("slug = ?", slug).First(&created); fErr != nil || created.ID == 0 {
				return ErrAssessmentNotFound
			}
			existingCount, _ := tx.Model(&models.AssessmentQuestion{}).Where("assessment_id = ?", created.ID).Count()
			if existingCount == 0 {
				for idx, qid := range picked {
					if cErr := tx.Create(&models.AssessmentQuestion{
						AssessmentID: created.ID,
						QuestionID:   qid,
						SeqNo:        idx + 1,
					}); cErr != nil {
						return cErr
					}
				}
			}
			return nil
		})
		if err != nil {
			return nil, err
		}
		if err := facades.Orm().Query().Where("slug = ?", slug).First(&assessment); err != nil || assessment.ID == 0 {
			return nil, ErrAssessmentNotFound
		}
	}

	items, err := s.enrichAssessmentsForUser([]models.Assessment{assessment}, userID, now)
	if err != nil {
		return nil, err
	}
	return &items[0], nil
}

func (s *AssessmentService) generateDailyQuizForDate(dateStr, slug string, wibNow time.Time) error {
	var allQuestions []models.Question
	if err := facades.Orm().Query().Select("id", "subtest").Order("id asc").Find(&allQuestions); err != nil {
		return err
	}
	if len(allQuestions) == 0 {
		return ErrEmptyQuestionBank
	}

	bySubtest := map[string][]uint{
		"TWK": {},
		"TIU": {},
		"TKP": {},
	}
	for _, q := range allQuestions {
		bySubtest[q.Subtest] = append(bySubtest[q.Subtest], q.ID)
	}

	dayOffset := wibNow.Year()*366 + wibNow.YearDay()
	picked := make([]uint, 0, 10)
	used := make(map[uint]bool)

	pickFrom := func(sub string, want int) {
		pool := bySubtest[sub]
		if len(pool) == 0 {
			return
		}
		start := (dayOffset * 7) % len(pool)
		for i := 0; i < len(pool) && len(picked) < 10 && want > 0; i++ {
			qid := pool[(start+i)%len(pool)]
			if !used[qid] {
				used[qid] = true
				picked = append(picked, qid)
				want--
			}
		}
	}

	pickFrom("TWK", 3)
	pickFrom("TIU", 3)
	pickFrom("TKP", 4)

	// Top up to 10 if any subtest had fewer questions than target
	for i := 0; i < len(allQuestions) && len(picked) < 10; i++ {
		qid := allQuestions[(dayOffset+i)%len(allQuestions)].ID
		if !used[qid] {
			used[qid] = true
			picked = append(picked, qid)
		}
	}

	title := fmt.Sprintf("Kuis Harian SKD — %s", wibNow.Format("02 Jan 2006"))

	return facades.Orm().Transaction(func(tx orm.Query) error {
		_, err := tx.Exec(`
			INSERT INTO assessments (slug, title, mode, quiz_date, duration_seconds, question_count, pg_twk, pg_tiu, pg_tkp, is_published, created_at, updated_at)
			VALUES (?, ?, 'daily_quiz', ?, 900, ?, 15, 15, 14, TRUE, NOW(), NOW())
			ON CONFLICT (quiz_date) DO NOTHING
		`, slug, title, dateStr, len(picked))
		if err != nil {
			return err
		}

		var created models.Assessment
		if err := tx.Where("quiz_date = ?", dateStr).First(&created); err != nil || created.ID == 0 {
			return ErrAssessmentNotFound
		}

		var existingCount int64
		existingCount, err = tx.Model(&models.AssessmentQuestion{}).Where("assessment_id = ?", created.ID).Count()
		if err != nil {
			return err
		}
		if existingCount > 0 {
			return nil
		}

		for idx, qid := range picked {
			if _, err := tx.Exec(`
				INSERT INTO assessment_questions (assessment_id, question_id, seq_no)
				VALUES (?, ?, ?)
				ON CONFLICT DO NOTHING
			`, created.ID, qid, idx+1); err != nil {
				return err
			}
		}
		return nil
	})
}

func (s *AssessmentService) ListTryouts(userID uint, now time.Time) ([]AssessmentCatalogItemDTO, error) {
	var assessments []models.Assessment
	if err := facades.Orm().Query().
		Where("mode = ? AND is_published = ?", models.AssessmentModeCatTryout, true).
		Order("id desc").
		Find(&assessments); err != nil {
		return nil, err
	}
	return s.enrichAssessmentsForUser(assessments, userID, now)
}

func (s *AssessmentService) GetTryoutDetail(slug string, userID uint, now time.Time) (*AssessmentCatalogItemDTO, []AttemptSummaryDTO, error) {
	var assessment models.Assessment
	if err := facades.Orm().Query().Where("slug = ? AND is_published = ?", slug, true).First(&assessment); err != nil || assessment.ID == 0 {
		return nil, nil, ErrAssessmentNotFound
	}

	items, err := s.enrichAssessmentsForUser([]models.Assessment{assessment}, userID, now)
	if err != nil {
		return nil, nil, err
	}

	var attempts []models.Attempt
	if err := facades.Orm().Query().
		Where("user_id = ? AND assessment_id = ?", userID, assessment.ID).
		Order("id desc").
		Find(&attempts); err != nil {
		return nil, nil, err
	}

	history := make([]AttemptSummaryDTO, 0, len(attempts))
	for i := range attempts {
		att := &attempts[i]
		if att.Status == models.AttemptStatusInProgress && att.IsExpired(now) {
			if finalized, finErr := s.FinalizeAttempt(userID, att.UUID, now); finErr == nil {
				history = append(history, *finalized)
				continue
			}
		}
		history = append(history, s.buildAttemptSummary(att, &assessment))
	}

	return &items[0], history, nil
}

func (s *AssessmentService) enrichAssessmentsForUser(assessments []models.Assessment, userID uint, now time.Time) ([]AssessmentCatalogItemDTO, error) {
	if len(assessments) == 0 {
		return []AssessmentCatalogItemDTO{}, nil
	}
	ids := make([]any, 0, len(assessments))
	for _, a := range assessments {
		ids = append(ids, a.ID)
	}

	var attempts []models.Attempt
	if err := facades.Orm().Query().
		Where("user_id = ?", userID).
		WhereIn("assessment_id", ids).
		Order("id asc").
		Find(&attempts); err != nil {
		return nil, err
	}

	// Lazily expire any stale in-progress attempt so catalog status is accurate
	for i := range attempts {
		if attempts[i].Status == models.AttemptStatusInProgress && attempts[i].IsExpired(now) {
			if _, finErr := s.FinalizeAttempt(userID, attempts[i].UUID, now); finErr == nil {
				_ = facades.Orm().Query().Where("id = ?", attempts[i].ID).First(&attempts[i])
			}
		}
	}

	byAssessment := make(map[uint][]models.Attempt)
	for _, att := range attempts {
		byAssessment[att.AssessmentID] = append(byAssessment[att.AssessmentID], att)
	}

	out := make([]AssessmentCatalogItemDTO, 0, len(assessments))
	for _, a := range assessments {
		dto := AssessmentCatalogItemDTO{
			ID:              a.ID,
			Slug:            a.Slug,
			Title:           a.Title,
			Mode:            a.Mode,
			QuizDate:        a.QuizDate,
			DurationSeconds: a.DurationSeconds,
			QuestionCount:   a.QuestionCount,
			PgTWK:           a.PgTWK,
			PgTIU:           a.PgTIU,
			PgTKP:           a.PgTKP,
		}
		for _, att := range byAssessment[a.ID] {
			if att.Status == models.AttemptStatusInProgress {
				u := att.UUID
				dto.ActiveAttemptUUID = &u
			} else if att.Status == models.AttemptStatusCompleted {
				dto.AttemptCount++
				u := att.UUID
				dto.LastCompletedUUID = &u
				dto.LastAttemptAt = att.CompletedAt
				if att.IsOfficialRanking {
					sc := att.ScoreTotal
					pg := att.PassedPG
					dto.OfficialScore = &sc
					dto.OfficialPassedPG = &pg
				}
			}
		}
		out = append(out, dto)
	}
	return out, nil
}

// StartOrResumeAttempt creates a new attempt or returns an active in-progress attempt.
func (s *AssessmentService) StartOrResumeAttempt(userID uint, slug string, now time.Time) (*AttemptSessionDTO, error) {
	var assessment models.Assessment
	if err := facades.Orm().Query().Where("slug = ? AND is_published = ?", slug, true).First(&assessment); err != nil || assessment.ID == 0 {
		return nil, ErrAssessmentNotFound
	}

	var active models.Attempt
	if err := facades.Orm().Query().
		Where("user_id = ? AND assessment_id = ? AND status = ?", userID, assessment.ID, models.AttemptStatusInProgress).
		First(&active); err == nil && active.ID > 0 {
		if !active.IsExpired(now) {
			return s.GetAttemptSession(userID, active.UUID, now)
		}
		// Lazily finalize expired session before opening a fresh re-test session
		if _, err := s.FinalizeAttempt(userID, active.UUID, now); err != nil {
			return nil, err
		}
	}

	uid, err := NewUUIDv4()
	if err != nil {
		return nil, err
	}
	expiresAt := now.Add(time.Duration(assessment.DurationSeconds) * time.Second)
	newAttempt := models.Attempt{
		UUID:              uid,
		UserID:            userID,
		AssessmentID:      assessment.ID,
		Status:            models.AttemptStatusInProgress,
		IsOfficialRanking: false,
		StartedAt:         now,
		ExpiresAt:         expiresAt,
		CreatedAt:         now,
		UpdatedAt:         now,
	}
	if err := facades.Orm().Query().Create(&newAttempt); err != nil {
		return nil, err
	}

	return s.GetAttemptSession(userID, newAttempt.UUID, now)
}

// GetAttemptSession loads exam questions WITHOUT answer keys or explanations (anti-scraping).
func (s *AssessmentService) GetAttemptSession(userID uint, attemptUUID string, now time.Time) (*AttemptSessionDTO, error) {
	var attempt models.Attempt
	if err := facades.Orm().Query().Where("uuid = ? AND user_id = ?", attemptUUID, userID).First(&attempt); err != nil || attempt.ID == 0 {
		return nil, ErrAttemptNotFound
	}

	var assessment models.Assessment
	if err := facades.Orm().Query().Where("id = ?", attempt.AssessmentID).First(&assessment); err != nil || assessment.ID == 0 {
		return nil, ErrAssessmentNotFound
	}

	if attempt.Status == models.AttemptStatusInProgress && attempt.IsExpired(now) {
		if _, err := s.FinalizeAttempt(userID, attempt.UUID, now); err != nil {
			return nil, err
		}
		_ = facades.Orm().Query().Where("id = ?", attempt.ID).First(&attempt)
	}

	dto := &AttemptSessionDTO{
		UUID:            attempt.UUID,
		AssessmentSlug:  assessment.Slug,
		AssessmentTitle: assessment.Title,
		Mode:            assessment.Mode,
		Status:          attempt.Status,
		StartedAt:       attempt.StartedAt,
		ExpiresAt:       attempt.ExpiresAt,
		ServerNow:       now,
		DurationSeconds: assessment.DurationSeconds,
	}

	if attempt.Status != models.AttemptStatusInProgress {
		return dto, nil
	}

	questions, seqMap, err := s.loadOrderedQuestions(assessment.ID)
	if err != nil {
		return nil, err
	}

	var saved []models.AttemptAnswer
	if err := facades.Orm().Query().Where("attempt_id = ?", attempt.ID).Find(&saved); err != nil {
		return nil, err
	}
	ansMap := make(map[uint]models.AttemptAnswer, len(saved))
	for _, a := range saved {
		ansMap[a.QuestionID] = a
	}

	examQuestions := make([]models.ExamQuestionDTO, 0, len(questions))
	for _, q := range questions {
		var sel *string
		doubt := false
		if ans, ok := ansMap[q.ID]; ok {
			if ans.SelectedOption != nil {
				trimmed := strings.TrimSpace(*ans.SelectedOption)
				if trimmed != "" {
					sel = &trimmed
				}
			}
			doubt = ans.IsDoubtful
		}
		examQuestions = append(examQuestions, q.ToExamDTO(seqMap[q.ID], sel, doubt))
	}
	dto.Questions = examQuestions
	return dto, nil
}

// BatchUpsertAnswers performs a single multi-row PostgreSQL UPSERT into attempt_answers.
func (s *AssessmentService) BatchUpsertAnswers(userID uint, attemptUUID string, items []AnswerPatchItem, now time.Time) (int, error) {
	if len(items) > 120 {
		return 0, fmt.Errorf("%w: maksimal 120 jawaban per batch", ErrValidationFailed)
	}

	var attempt models.Attempt
	if err := facades.Orm().Query().Where("uuid = ? AND user_id = ?", attemptUUID, userID).First(&attempt); err != nil || attempt.ID == 0 {
		return 0, ErrAttemptNotFound
	}
	if attempt.Status != models.AttemptStatusInProgress {
		return 0, ErrAttemptExpired
	}
	if !attempt.WithinGraceWindow(now, models.AttemptGraceWindow) {
		_, _ = s.FinalizeAttempt(userID, attempt.UUID, now)
		return 0, ErrAttemptExpired
	}
	if len(items) == 0 {
		return 0, nil
	}

	// Verify questions belong to this assessment
	var allowedRows []models.AssessmentQuestion
	if err := facades.Orm().Query().Where("assessment_id = ?", attempt.AssessmentID).Find(&allowedRows); err != nil {
		return 0, err
	}
	allowedSet := make(map[uint]bool, len(allowedRows))
	for _, r := range allowedRows {
		allowedSet[r.QuestionID] = true
	}

	// Deduplicate by question_id (keep last occurrence in batch)
	dedup := make(map[uint]AnswerPatchItem, len(items))
	order := make([]uint, 0, len(items))
	for _, it := range items {
		if !allowedSet[it.QuestionID] {
			return 0, fmt.Errorf("%w: question_id %d tidak terdaftar di paket ujian ini", ErrValidationFailed, it.QuestionID)
		}
		if it.SelectedOption != nil {
			opt := strings.ToUpper(strings.TrimSpace(*it.SelectedOption))
			if opt == "" {
				it.SelectedOption = nil
			} else if opt != "A" && opt != "B" && opt != "C" && opt != "D" && opt != "E" {
				return 0, fmt.Errorf("%w: pilihan jawaban harus A-E atau kosong", ErrValidationFailed)
			} else {
				it.SelectedOption = &opt
			}
		}
		if _, seen := dedup[it.QuestionID]; !seen {
			order = append(order, it.QuestionID)
		}
		dedup[it.QuestionID] = it
	}

	placeholders := make([]string, 0, len(order))
	args := make([]any, 0, len(order)*5)
	for _, qid := range order {
		it := dedup[qid]
		placeholders = append(placeholders, "(?, ?, ?, ?, ?)")
		var optArg any = nil
		if it.SelectedOption != nil {
			optArg = *it.SelectedOption
		}
		args = append(args, attempt.ID, qid, optArg, it.IsDoubtful, now)
	}

	upsertSQL := fmt.Sprintf(`
		INSERT INTO attempt_answers (attempt_id, question_id, selected_option, is_doubtful, updated_at)
		VALUES %s
		ON CONFLICT (attempt_id, question_id)
		DO UPDATE SET
			selected_option = EXCLUDED.selected_option,
			is_doubtful = EXCLUDED.is_doubtful,
			updated_at = EXCLUDED.updated_at
	`, strings.Join(placeholders, ", "))

	if _, err := facades.Orm().Query().Exec(upsertSQL, args...); err != nil {
		return 0, err
	}
	return len(order), nil
}

// FinalizeAttempt calculates TWK/TIU/TKP scores, Passing Grade, and first-attempt official ranking inside a row-locked transaction.
func (s *AssessmentService) FinalizeAttempt(userID uint, attemptUUID string, now time.Time) (*AttemptSummaryDTO, error) {
	var finalAttempt models.Attempt
	var assessment models.Assessment

	err := facades.Orm().Transaction(func(tx orm.Query) error {
		var locked []models.Attempt
		if err := tx.Raw(`SELECT * FROM attempts WHERE uuid = ? AND user_id = ? FOR UPDATE`, attemptUUID, userID).Scan(&locked); err != nil {
			return err
		}
		if len(locked) == 0 {
			return ErrAttemptNotFound
		}
		att := locked[0]

		if err := tx.Where("id = ?", att.AssessmentID).First(&assessment); err != nil || assessment.ID == 0 {
			return ErrAssessmentNotFound
		}

		if att.Status == models.AttemptStatusCompleted {
			finalAttempt = att
			return nil
		}

		// Update per-answer score_awarded from question_options
		if _, err := tx.Exec(`
			UPDATE attempt_answers aa
			SET score_awarded = COALESCE(qo.score_weight, 0)
			FROM question_options qo
			WHERE aa.attempt_id = ?
			  AND qo.question_id = aa.question_id
			  AND qo.option_key = aa.selected_option
		`, att.ID); err != nil {
			return err
		}
		if _, err := tx.Exec(`
			UPDATE attempt_answers
			SET score_awarded = 0
			WHERE attempt_id = ? AND selected_option IS NULL
		`, att.ID); err != nil {
			return err
		}

		type subtestAgg struct {
			Subtest string `gorm:"column:subtest"`
			Score   int    `gorm:"column:score"`
		}
		var aggs []subtestAgg
		if err := tx.Raw(`
			SELECT q.subtest, COALESCE(SUM(aa.score_awarded), 0) AS score
			FROM assessment_questions aq
			JOIN questions q ON q.id = aq.question_id
			LEFT JOIN attempt_answers aa ON aa.attempt_id = ? AND aa.question_id = q.id
			WHERE aq.assessment_id = ?
			GROUP BY q.subtest
		`, att.ID, assessment.ID).Scan(&aggs); err != nil {
			return err
		}

		scoreTWK, scoreTIU, scoreTKP := 0, 0, 0
		for _, a := range aggs {
			switch a.Subtest {
			case "TWK":
				scoreTWK = a.Score
			case "TIU":
				scoreTIU = a.Score
			case "TKP":
				scoreTKP = a.Score
			}
		}
		scoreTotal := scoreTWK + scoreTIU + scoreTKP

		passedPG := false
		if assessment.Mode == models.AssessmentModeCatTryout {
			passedPG = scoreTWK >= assessment.PgTWK && scoreTIU >= assessment.PgTIU && scoreTKP >= assessment.PgTKP
		} else {
			maxPossible := assessment.QuestionCount * 5
			if maxPossible <= 0 {
				maxPossible = 50
			}
			target := int(math.Ceil(float64(maxPossible) * 0.70))
			passedPG = scoreTotal >= target
		}

		// Serialize first-attempt check per (user_id, assessment_id)
		var officialCount int64
		officialCount, err := tx.Model(&models.Attempt{}).
			Where("user_id = ? AND assessment_id = ? AND is_official_ranking = ?", userID, assessment.ID, true).
			Count()
		if err != nil {
			return err
		}
		isOfficial := officialCount == 0

		completedAt := now
		if now.After(att.ExpiresAt) {
			completedAt = att.ExpiresAt
		}
		dur := int(completedAt.Sub(att.StartedAt).Seconds())
		if dur < 0 {
			dur = 0
		}
		if dur > assessment.DurationSeconds {
			dur = assessment.DurationSeconds
		}

		if _, err := tx.Exec(`
			UPDATE attempts
			SET status = 'completed',
			    is_official_ranking = ?,
			    completed_at = ?,
			    duration_used_seconds = ?,
			    score_twk = ?,
			    score_tiu = ?,
			    score_tkp = ?,
			    score_total = ?,
			    passed_pg = ?,
			    updated_at = NOW()
			WHERE id = ?
		`, isOfficial, completedAt, dur, scoreTWK, scoreTIU, scoreTKP, scoreTotal, passedPG, att.ID); err != nil {
			return err
		}

		att.Status = models.AttemptStatusCompleted
		att.IsOfficialRanking = isOfficial
		att.CompletedAt = &completedAt
		att.DurationUsedSecond = &dur
		att.ScoreTWK = scoreTWK
		att.ScoreTIU = scoreTIU
		att.ScoreTKP = scoreTKP
		att.ScoreTotal = scoreTotal
		att.PassedPG = passedPG
		finalAttempt = att
		return nil
	})
	if err != nil {
		return nil, err
	}

	summary := s.buildAttemptSummary(&finalAttempt, &assessment)
	return &summary, nil
}

// GetAttemptReview returns answer keys, option weights, and explanations ONLY after completion.
func (s *AssessmentService) GetAttemptReview(userID uint, attemptUUID string, now time.Time) (*AttemptReviewResponse, error) {
	var attempt models.Attempt
	if err := facades.Orm().Query().Where("uuid = ? AND user_id = ?", attemptUUID, userID).First(&attempt); err != nil || attempt.ID == 0 {
		return nil, ErrAttemptNotFound
	}

	if attempt.Status == models.AttemptStatusInProgress {
		if attempt.IsExpired(now) {
			if _, err := s.FinalizeAttempt(userID, attempt.UUID, now); err != nil {
				return nil, err
			}
			_ = facades.Orm().Query().Where("id = ?", attempt.ID).First(&attempt)
		} else {
			return nil, ErrAttemptNotCompleted
		}
	}

	var assessment models.Assessment
	if err := facades.Orm().Query().Where("id = ?", attempt.AssessmentID).First(&assessment); err != nil || assessment.ID == 0 {
		return nil, ErrAssessmentNotFound
	}

	questions, seqMap, err := s.loadOrderedQuestions(assessment.ID)
	if err != nil {
		return nil, err
	}

	var answers []models.AttemptAnswer
	if err := facades.Orm().Query().Where("attempt_id = ?", attempt.ID).Find(&answers); err != nil {
		return nil, err
	}
	ansMap := make(map[uint]models.AttemptAnswer, len(answers))
	for _, a := range answers {
		ansMap[a.QuestionID] = a
	}

	reviewItems := make([]models.ReviewQuestionDTO, 0, len(questions))
	for _, q := range questions {
		var sel *string
		doubt := false
		awarded := 0
		if ans, ok := ansMap[q.ID]; ok {
			if ans.SelectedOption != nil {
				trimmed := strings.TrimSpace(*ans.SelectedOption)
				if trimmed != "" {
					sel = &trimmed
				}
			}
			doubt = ans.IsDoubtful
			awarded = ans.ScoreAwarded
		}
		reviewItems = append(reviewItems, q.ToReviewDTO(seqMap[q.ID], sel, doubt, awarded))
	}

	return &AttemptReviewResponse{
		Summary:   s.buildAttemptSummary(&attempt, &assessment),
		Questions: reviewItems,
	}, nil
}

type HistoryFilter struct {
	Mode         string
	OfficialOnly *bool
	Page         int
	PerPage      int
}

type HistoryListResponse struct {
	Total   int64               `json:"total"`
	Page    int                 `json:"page"`
	PerPage int                 `json:"per_page"`
	Items   []AttemptSummaryDTO `json:"items"`
}

func (s *AssessmentService) ListHistory(userID uint, filter HistoryFilter, now time.Time) (*HistoryListResponse, error) {
	if filter.Page < 1 {
		filter.Page = 1
	}
	if filter.PerPage < 1 || filter.PerPage > 100 {
		filter.PerPage = 20
	}

	// Lazily finalize any expired in-progress attempts for this user first
	var activeExpired []models.Attempt
	_ = facades.Orm().Query().
		Where("user_id = ? AND status = ? AND expires_at < ?", userID, models.AttemptStatusInProgress, now).
		Find(&activeExpired)
	for _, exp := range activeExpired {
		_, _ = s.FinalizeAttempt(userID, exp.UUID, now)
	}

	type historyJoinRow struct {
		models.Attempt
		AssessmentSlug  string `gorm:"column:assessment_slug"`
		AssessmentTitle string `gorm:"column:assessment_title"`
		AssessmentMode  string `gorm:"column:assessment_mode"`
		QuestionCount   int    `gorm:"column:question_count"`
		PgTWK           int    `gorm:"column:pg_twk"`
		PgTIU           int    `gorm:"column:pg_tiu"`
		PgTKP           int    `gorm:"column:pg_tkp"`
	}

	whereParts := []string{"att.user_id = ?", "att.status = 'completed'"}
	args := []any{userID}
	if filter.Mode == models.AssessmentModeDailyQuiz || filter.Mode == models.AssessmentModeCatTryout {
		whereParts = append(whereParts, "ass.mode = ?")
		args = append(args, filter.Mode)
	}
	if filter.OfficialOnly != nil {
		whereParts = append(whereParts, "att.is_official_ranking = ?")
		args = append(args, *filter.OfficialOnly)
	}
	whereClause := strings.Join(whereParts, " AND ")

	type countHolder struct {
		Total int64 `gorm:"column:total"`
	}
	var ch []countHolder
	countSQL := fmt.Sprintf(`
		SELECT COUNT(*) AS total
		FROM attempts att
		JOIN assessments ass ON ass.id = att.assessment_id
		WHERE %s
	`, whereClause)
	if err := facades.Orm().Query().Raw(countSQL, args...).Scan(&ch); err != nil {
		return nil, err
	}
	var total int64
	if len(ch) > 0 {
		total = ch[0].Total
	}

	offset := (filter.Page - 1) * filter.PerPage
	listArgs := append(append([]any{}, args...), filter.PerPage, offset)
	listSQL := fmt.Sprintf(`
		SELECT
			att.*,
			ass.slug AS assessment_slug,
			ass.title AS assessment_title,
			ass.mode AS assessment_mode,
			ass.question_count,
			ass.pg_twk,
			ass.pg_tiu,
			ass.pg_tkp
		FROM attempts att
		JOIN assessments ass ON ass.id = att.assessment_id
		WHERE %s
		ORDER BY att.completed_at DESC, att.id DESC
		LIMIT ? OFFSET ?
	`, whereClause)

	var rows []historyJoinRow
	if err := facades.Orm().Query().Raw(listSQL, listArgs...).Scan(&rows); err != nil {
		return nil, err
	}

	items := make([]AttemptSummaryDTO, 0, len(rows))
	for _, r := range rows {
		ass := models.Assessment{
			Slug:          r.AssessmentSlug,
			Title:         r.AssessmentTitle,
			Mode:          r.AssessmentMode,
			QuestionCount: r.QuestionCount,
			PgTWK:         r.PgTWK,
			PgTIU:         r.PgTIU,
			PgTKP:         r.PgTKP,
		}
		items = append(items, s.buildAttemptSummary(&r.Attempt, &ass))
	}

	return &HistoryListResponse{
		Total:   total,
		Page:    filter.Page,
		PerPage: filter.PerPage,
		Items:   items,
	}, nil
}

func (s *AssessmentService) loadOrderedQuestions(assessmentID uint) ([]models.Question, map[uint]int, error) {
	var links []models.AssessmentQuestion
	if err := facades.Orm().Query().
		Where("assessment_id = ?", assessmentID).
		Order("seq_no asc").
		Find(&links); err != nil {
		return nil, nil, err
	}
	if len(links) == 0 {
		return []models.Question{}, map[uint]int{}, nil
	}

	qids := make([]any, 0, len(links))
	seqMap := make(map[uint]int, len(links))
	for _, l := range links {
		qids = append(qids, l.QuestionID)
		seqMap[l.QuestionID] = l.SeqNo
	}

	var questions []models.Question
	if err := facades.Orm().Query().WhereIn("id", qids).Find(&questions); err != nil {
		return nil, nil, err
	}

	var options []models.QuestionOption
	if err := facades.Orm().Query().
		WhereIn("question_id", qids).
		Order("question_id asc, option_key asc").
		Find(&options); err != nil {
		return nil, nil, err
	}
	optMap := make(map[uint][]models.QuestionOption, len(questions))
	for _, o := range options {
		optMap[o.QuestionID] = append(optMap[o.QuestionID], o)
	}

	qByID := make(map[uint]models.Question, len(questions))
	for _, q := range questions {
		q.Options = optMap[q.ID]
		qByID[q.ID] = q
	}

	ordered := make([]models.Question, 0, len(links))
	for _, l := range links {
		if q, ok := qByID[l.QuestionID]; ok {
			ordered = append(ordered, q)
		}
	}
	return ordered, seqMap, nil
}

func (s *AssessmentService) buildAttemptSummary(att *models.Attempt, ass *models.Assessment) AttemptSummaryDTO {
	dur := 0
	if att.DurationUsedSecond != nil {
		dur = *att.DurationUsedSecond
	}
	maxScore := ass.QuestionCount * 5
	if maxScore <= 0 {
		maxScore = 550
	}
	return AttemptSummaryDTO{
		UUID:                att.UUID,
		AssessmentSlug:      ass.Slug,
		AssessmentTitle:     ass.Title,
		Mode:                ass.Mode,
		Status:              att.Status,
		IsOfficialRanking:   att.IsOfficialRanking,
		StartedAt:           att.StartedAt,
		ExpiresAt:           att.ExpiresAt,
		CompletedAt:         att.CompletedAt,
		DurationUsedSeconds: dur,
		ScoreTWK:            att.ScoreTWK,
		ScoreTIU:            att.ScoreTIU,
		ScoreTKP:            att.ScoreTKP,
		ScoreTotal:          att.ScoreTotal,
		MaxScore:            maxScore,
		PgTWK:               ass.PgTWK,
		PgTIU:               ass.PgTIU,
		PgTKP:               ass.PgTKP,
		PassedPG:            att.PassedPG,
	}
}
