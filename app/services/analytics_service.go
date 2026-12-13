package services

import (
	"fmt"
	"math"
	"strings"
	"time"

	"goravel/app/facades"
)

type AnalyticsSummary struct {
	CompletedSessions   int        `json:"completed_sessions"`
	TotalTryouts        int        `json:"total_tryouts"`
	TotalDailyQuizzes   int        `json:"total_daily_quizzes"`
	TotalDrilling       int        `json:"total_drilling"`
	PassedCount         int        `json:"passed_count"`
	TotalQuestions      int        `json:"total_questions"`
	AnsweredQuestions   int        `json:"answered_questions"`
	HighestScore        int        `json:"highest_score"`
	AverageScore        float64    `json:"average_score"`
	OverallAccuracyPct  float64    `json:"overall_accuracy_pct"`
	AnsweredAccuracyPct float64    `json:"answered_accuracy_pct"`
	TotalStudySeconds   int        `json:"total_study_seconds"`
	ScoreDeltaPct       *float64   `json:"score_delta_pct,omitempty"`
	LastActivityAt      *time.Time `json:"last_activity_at,omitempty"`
}

type AnalyticsDistribution struct {
	TotalQuestions int     `json:"total_questions"`
	CorrectCount   int     `json:"correct_count"`
	WrongCount     int     `json:"wrong_count"`
	Unanswered     int     `json:"unanswered_count"`
	CorrectPct     float64 `json:"correct_pct"`
	WrongPct       float64 `json:"wrong_pct"`
	UnansweredPct  float64 `json:"unanswered_pct"`
}

type AnalyticsSubtestStat struct {
	Subtest       string  `json:"subtest"`
	Label         string  `json:"label"`
	Total         int     `json:"total"`
	Answered      int     `json:"answered"`
	CorrectCount  int     `json:"correct_count"`
	ScoreEarned   int     `json:"score_earned"`
	MaxScore      int     `json:"max_score"`
	AccuracyPct   float64 `json:"accuracy_pct"`
	AvgScore      float64 `json:"avg_score"`
	SessionCount  int     `json:"session_count"`
}

type AnalyticsTopicStat struct {
	Subtest     string  `json:"subtest"`
	Category    string  `json:"category"`
	Total       int     `json:"total"`
	Answered    int     `json:"answered"`
	Correct     int     `json:"correct"`
	ScoreEarned int     `json:"score_earned"`
	MaxScore    int     `json:"max_score"`
	AccuracyPct float64 `json:"accuracy_pct"`
}

type AnalyticsTrendPoint struct {
	UUID        string    `json:"uuid"`
	Title       string    `json:"title"`
	Mode        string    `json:"mode"`
	Score       int       `json:"score"`
	MaxScore    int       `json:"max_score"`
	ScorePct    float64   `json:"score_pct"`
	CompletedAt time.Time `json:"completed_at"`
}

type AnalyticsRecentSession struct {
	UUID            string    `json:"uuid"`
	Title           string    `json:"title"`
	Mode            string    `json:"mode"`
	QuestionCount   int       `json:"question_count"`
	Score           int       `json:"score"`
	MaxScore        int       `json:"max_score"`
	AccuracyPct     float64   `json:"accuracy_pct"`
	DurationSeconds int       `json:"duration_seconds"`
	CompletedAt     time.Time `json:"completed_at"`
	ReviewRoute     string    `json:"review_route"`
}

type AnalyticsFocusRecommendation struct {
	HasData     bool    `json:"has_data"`
	Subtest     string  `json:"subtest"`
	Category    string  `json:"category"`
	AccuracyPct float64 `json:"accuracy_pct"`
	Title       string  `json:"title"`
	Message     string  `json:"message"`
	ActionLabel string  `json:"action_label"`
	ActionHash  string  `json:"action_hash"`
}

type AnalyticsResponse struct {
	Scope         string                       `json:"scope"`
	OfficialOnly  bool                         `json:"official_only"`
	Summary       AnalyticsSummary             `json:"summary"`
	Distribution  AnalyticsDistribution        `json:"distribution"`
	Strongest     *AnalyticsSubtestStat        `json:"strongest,omitempty"`
	Weakest       *AnalyticsSubtestStat        `json:"weakest,omitempty"`
	Focus         AnalyticsFocusRecommendation `json:"focus"`
	SubtestStats  []AnalyticsSubtestStat       `json:"subtest_stats"`
	TopicStats    []AnalyticsTopicStat         `json:"topic_stats"`
	ScoreTrend    []AnalyticsTrendPoint        `json:"score_trend"`
	RecentSession []AnalyticsRecentSession     `json:"recent_sessions"`
}

type AnalyticsService struct{}

func NewAnalyticsService() *AnalyticsService {
	return &AnalyticsService{}
}

func (s *AnalyticsService) GetLearningAnalytics(userID uint, scope string, officialOnly bool) (*AnalyticsResponse, error) {
	scope = strings.ToLower(strings.TrimSpace(scope))
	if scope != "cat_tryout" && scope != "daily_quiz" && scope != "drilling" {
		scope = "all"
	}

	includeAttempts := scope == "all" || scope == "cat_tryout" || scope == "daily_quiz"
	includeDrilling := scope == "all" || scope == "drilling"

	attemptModeFilter := ""
	if scope == "cat_tryout" {
		attemptModeFilter = " AND ass.mode = 'cat_tryout'"
	} else if scope == "daily_quiz" {
		attemptModeFilter = " AND ass.mode = 'daily_quiz'"
	}
	if officialOnly {
		attemptModeFilter += " AND att.is_official_ranking = TRUE"
	}

	// 1. Unified session rows (ordered newest first, limited to 200 recent completed sessions for trend/summary)
	type unifiedSessionRow struct {
		UUID        string    `gorm:"column:uuid"`
		Title       string    `gorm:"column:title"`
		Mode        string    `gorm:"column:mode"`
		QCount      int       `gorm:"column:q_count"`
		Score       int       `gorm:"column:score"`
		MaxScore    int       `gorm:"column:max_score"`
		DurSec      int       `gorm:"column:dur_sec"`
		PassedPG    bool      `gorm:"column:passed_pg"`
		CompletedAt time.Time `gorm:"column:completed_at"`
	}

	var unionParts []string
	var unionArgs []any

	if includeAttempts {
		unionParts = append(unionParts, fmt.Sprintf(`
			SELECT
				att.uuid::TEXT AS uuid,
				ass.title,
				ass.mode,
				COALESCE((SELECT COUNT(*) FROM assessment_questions aq WHERE aq.assessment_id = att.assessment_id), 0) AS q_count,
				att.score_total AS score,
				COALESCE((SELECT COUNT(*) FROM assessment_questions aq WHERE aq.assessment_id = att.assessment_id) * 5, 0) AS max_score,
				COALESCE(att.duration_used_seconds, GREATEST(0, EXTRACT(EPOCH FROM (LEAST(att.completed_at, att.expires_at) - att.started_at))::INT)) AS dur_sec,
				att.passed_pg,
				COALESCE(att.completed_at, att.updated_at) AS completed_at
			FROM attempts att
			JOIN assessments ass ON ass.id = att.assessment_id
			WHERE att.user_id = ? AND att.status = 'completed' %s
		`, attemptModeFilter))
		unionArgs = append(unionArgs, userID)
	}

	if includeDrilling {
		unionParts = append(unionParts, `
			SELECT
				ds.uuid::TEXT AS uuid,
				CASE
					WHEN TRIM(ds.category) <> '' THEN 'Drilling ' || ds.subtest || ' · ' || ds.category
					ELSE 'Drilling ' || ds.subtest
				END AS title,
				'drilling' AS mode,
				ds.question_count AS q_count,
				ds.total_score AS score,
				ds.max_score,
				GREATEST(0, EXTRACT(EPOCH FROM (LEAST(COALESCE(ds.submitted_at, ds.updated_at), ds.expires_at) - ds.started_at))::INT) AS dur_sec,
				FALSE AS passed_pg,
				COALESCE(ds.submitted_at, ds.updated_at) AS completed_at
			FROM drilling_sessions ds
			WHERE ds.user_id = ? AND ds.status = 'completed'
		`)
		unionArgs = append(unionArgs, userID)
	}

	sessions := make([]unifiedSessionRow, 0)
	if len(unionParts) > 0 {
		sqlSessions := fmt.Sprintf(`
			SELECT * FROM (%s) s
			ORDER BY s.completed_at DESC
			LIMIT 200
		`, strings.Join(unionParts, " UNION ALL "))
		if err := facades.Orm().Query().Raw(sqlSessions, unionArgs...).Scan(&sessions); err != nil {
			return nil, err
		}
	}

	summary := AnalyticsSummary{}
	totalScoreSum := 0
	for i, sRow := range sessions {
		summary.CompletedSessions++
		switch sRow.Mode {
		case "cat_tryout":
			summary.TotalTryouts++
			if sRow.PassedPG {
				summary.PassedCount++
			}
		case "daily_quiz":
			summary.TotalDailyQuizzes++
		case "drilling":
			summary.TotalDrilling++
		}
		summary.TotalQuestions += sRow.QCount
		summary.TotalStudySeconds += sRow.DurSec
		totalScoreSum += sRow.Score
		if sRow.Score > summary.HighestScore {
			summary.HighestScore = sRow.Score
		}
		if i == 0 {
			ts := sRow.CompletedAt
			summary.LastActivityAt = &ts
		}
	}
	if summary.CompletedSessions > 0 {
		summary.AverageScore = round1(float64(totalScoreSum) / float64(summary.CompletedSessions))
	}
	if len(sessions) >= 2 && sessions[1].MaxScore > 0 && sessions[0].MaxScore > 0 {
		prevPct := (float64(sessions[1].Score) / float64(sessions[1].MaxScore)) * 100
		currPct := (float64(sessions[0].Score) / float64(sessions[0].MaxScore)) * 100
		if prevPct > 0 {
			delta := round1(currPct - prevPct)
			summary.ScoreDeltaPct = &delta
		} else {
			delta := round1(currPct)
			summary.ScoreDeltaPct = &delta
		}
	}

	// 2. Per-subtest and per-topic breakdown from completed questions
	type topicAggRow struct {
		Subtest      string `gorm:"column:subtest"`
		Category     string `gorm:"column:category"`
		Total        int    `gorm:"column:total"`
		Answered     int    `gorm:"column:answered"`
		Correct      int    `gorm:"column:correct"`
		ScoreEarned  int    `gorm:"column:score_earned"`
		SessionCount int    `gorm:"column:session_count"`
	}

	var qParts []string
	var qArgs []any

	if includeAttempts {
		qParts = append(qParts, fmt.Sprintf(`
			SELECT
				q.subtest,
				COALESCE(NULLIF(TRIM(q.category), ''), 'Umum') AS category,
				att.id AS session_ref,
				CASE WHEN aa.selected_option IS NOT NULL AND TRIM(aa.selected_option) <> '' THEN 1 ELSE 0 END AS is_answered,
				CASE WHEN COALESCE(aa.score_awarded, 0) = 5 THEN 1 ELSE 0 END AS is_max_correct,
				COALESCE(aa.score_awarded, 0) AS score_earned
			FROM attempts att
			JOIN assessments ass ON ass.id = att.assessment_id
			JOIN assessment_questions aq ON aq.assessment_id = att.assessment_id
			JOIN questions q ON q.id = aq.question_id
			LEFT JOIN attempt_answers aa ON aa.attempt_id = att.id AND aa.question_id = aq.question_id
			WHERE att.user_id = ? AND att.status = 'completed' %s
		`, attemptModeFilter))
		qArgs = append(qArgs, userID)
	}

	if includeDrilling {
		qParts = append(qParts, `
			SELECT
				q.subtest,
				COALESCE(NULLIF(TRIM(q.category), ''), 'Umum') AS category,
				(1000000000 + ds.id) AS session_ref,
				CASE WHEN di.selected_option IS NOT NULL AND TRIM(di.selected_option) <> '' THEN 1 ELSE 0 END AS is_answered,
				CASE WHEN di.is_correct THEN 1 ELSE 0 END AS is_max_correct,
				di.score_earned
			FROM drilling_items di
			JOIN drilling_sessions ds ON ds.id = di.drilling_session_id
			JOIN questions q ON q.id = di.question_id
			WHERE ds.user_id = ? AND ds.status = 'completed'
		`)
		qArgs = append(qArgs, userID)
	}

	topicRows := make([]topicAggRow, 0)
	if len(qParts) > 0 {
		sqlTopics := fmt.Sprintf(`
			SELECT
				subtest,
				category,
				COUNT(*) AS total,
				SUM(is_answered) AS answered,
				SUM(is_max_correct) AS correct,
				SUM(score_earned) AS score_earned,
				COUNT(DISTINCT session_ref) AS session_count
			FROM (%s) raw_q
			GROUP BY subtest, category
			ORDER BY subtest ASC, total DESC, category ASC
		`, strings.Join(qParts, " UNION ALL "))
		if err := facades.Orm().Query().Raw(sqlTopics, qArgs...).Scan(&topicRows); err != nil {
			return nil, err
		}
	}

	// Subtest aggregation
	subMap := map[string]*AnalyticsSubtestStat{}
	subOrder := []string{"TWK", "TIU", "TKP"}
	subLabels := map[string]string{
		"TWK": "Tes Wawasan Kebangsaan",
		"TIU": "Tes Intelegensi Umum",
		"TKP": "Tes Karakteristik Pribadi",
	}

	dist := AnalyticsDistribution{}
	topicStats := make([]AnalyticsTopicStat, 0, len(topicRows))
	totalMaxScore := 0
	totalScoreEarnedAll := 0

	for _, r := range topicRows {
		st := strings.ToUpper(strings.TrimSpace(r.Subtest))
		maxScore := r.Total * 5
		totalMaxScore += maxScore
		totalScoreEarnedAll += r.ScoreEarned

		dist.TotalQuestions += r.Total
		dist.CorrectCount += r.Correct
		wrongInRow := r.Answered - r.Correct
		if wrongInRow < 0 {
			wrongInRow = 0
		}
		dist.WrongCount += wrongInRow
		dist.Unanswered += (r.Total - r.Answered)

		accPct := 0.0
		if st == "TKP" {
			if maxScore > 0 {
				accPct = round1((float64(r.ScoreEarned) / float64(maxScore)) * 100)
			}
		} else {
			if r.Total > 0 {
				accPct = round1((float64(r.Correct) / float64(r.Total)) * 100)
			}
		}

		topicStats = append(topicStats, AnalyticsTopicStat{
			Subtest:     st,
			Category:    r.Category,
			Total:       r.Total,
			Answered:    r.Answered,
			Correct:     r.Correct,
			ScoreEarned: r.ScoreEarned,
			MaxScore:    maxScore,
			AccuracyPct: accPct,
		})

		subStat, ok := subMap[st]
		if !ok {
			lbl := subLabels[st]
			if lbl == "" {
				lbl = st
			}
			subStat = &AnalyticsSubtestStat{
				Subtest: st,
				Label:   lbl,
			}
			subMap[st] = subStat
		}
		subStat.Total += r.Total
		subStat.Answered += r.Answered
		subStat.CorrectCount += r.Correct
		subStat.ScoreEarned += r.ScoreEarned
		subStat.MaxScore += maxScore
		if r.SessionCount > subStat.SessionCount {
			subStat.SessionCount = r.SessionCount
		}
	}

	summary.AnsweredQuestions = dist.CorrectCount + dist.WrongCount
	if dist.TotalQuestions > 0 {
		dist.CorrectPct = round1((float64(dist.CorrectCount) / float64(dist.TotalQuestions)) * 100)
		dist.WrongPct = round1((float64(dist.WrongCount) / float64(dist.TotalQuestions)) * 100)
		dist.UnansweredPct = round1((float64(dist.Unanswered) / float64(dist.TotalQuestions)) * 100)
		summary.OverallAccuracyPct = dist.CorrectPct
	}
	if summary.AnsweredQuestions > 0 {
		summary.AnsweredAccuracyPct = round1((float64(dist.CorrectCount) / float64(summary.AnsweredQuestions)) * 100)
	}
	if summary.TotalQuestions == 0 && dist.TotalQuestions > 0 {
		summary.TotalQuestions = dist.TotalQuestions
	}

	subtestStats := make([]AnalyticsSubtestStat, 0, len(subMap))
	var strongest, weakest *AnalyticsSubtestStat
	for _, st := range subOrder {
		if item, ok := subMap[st]; ok {
			if st == "TKP" && item.MaxScore > 0 {
				item.AccuracyPct = round1((float64(item.ScoreEarned) / float64(item.MaxScore)) * 100)
			} else if item.Total > 0 {
				item.AccuracyPct = round1((float64(item.CorrectCount) / float64(item.Total)) * 100)
			}
			if item.SessionCount > 0 {
				item.AvgScore = round1(float64(item.ScoreEarned) / float64(item.SessionCount))
			}
			copyItem := *item
			subtestStats = append(subtestStats, copyItem)

			if strongest == nil || copyItem.AccuracyPct > strongest.AccuracyPct {
				tmp := copyItem
				strongest = &tmp
			}
			if weakest == nil || copyItem.AccuracyPct < weakest.AccuracyPct {
				tmp := copyItem
				weakest = &tmp
			}
		}
	}

	// Weakest topic for actionable recommendation
	var weakestTopic *AnalyticsTopicStat
	for i := range topicStats {
		t := topicStats[i]
		if t.Total < 2 {
			continue
		}
		if weakestTopic == nil || t.AccuracyPct < weakestTopic.AccuracyPct {
			tmp := t
			weakestTopic = &tmp
		}
	}

	focus := AnalyticsFocusRecommendation{
		HasData:     summary.CompletedSessions > 0 && weakest != nil,
		Title:       "Belum Ada Data Analisis",
		Message:     "Selesaikan minimal 1 Tryout CAT, Kuis Harian, atau sesi Drilling untuk melihat pemetaan kekuatan subtes Anda.",
		ActionLabel: "Mulai Drilling Soal",
		ActionHash:  "#/drilling",
	}
	if focus.HasData && weakest != nil {
		if weakestTopic != nil && weakestTopic.Category != "Umum" {
			focus = AnalyticsFocusRecommendation{
				HasData:     true,
				Subtest:     weakestTopic.Subtest,
				Category:    weakestTopic.Category,
				AccuracyPct: weakestTopic.AccuracyPct,
				Title:       fmt.Sprintf("Fokus Prioritas: %s · %s", weakestTopic.Subtest, weakestTopic.Category),
				Message: fmt.Sprintf(
					"Akurasi Anda pada topik %s (%s) saat ini %.1f%%. Latih ulang soal pada topik ini untuk mendongkrak skor.",
					weakestTopic.Category, weakestTopic.Subtest, weakestTopic.AccuracyPct,
				),
				ActionLabel: "Latih Topik Ini",
				ActionHash:  fmt.Sprintf("#/drilling?subtest=%s&category=%s", weakestTopic.Subtest, weakestTopic.Category),
			}
		} else {
			focus = AnalyticsFocusRecommendation{
				HasData:     true,
				Subtest:     weakest.Subtest,
				AccuracyPct: weakest.AccuracyPct,
				Title:       fmt.Sprintf("Fokus Prioritas: %s", weakest.Label),
				Message: fmt.Sprintf(
					"Akurasi Anda pada subtes %s saat ini %.1f%%. Tambah sesi latihan terarah agar skor segera naik.",
					weakest.Label, weakest.AccuracyPct,
				),
				ActionLabel: fmt.Sprintf("Latih %s", weakest.Subtest),
				ActionHash:  fmt.Sprintf("#/drilling?subtest=%s", weakest.Subtest),
			}
		}
	}

	// 3. Trend points (chronological up to last 20 sessions)
	trendLimit := len(sessions)
	if trendLimit > 20 {
		trendLimit = 20
	}
	scoreTrend := make([]AnalyticsTrendPoint, 0, trendLimit)
	for i := trendLimit - 1; i >= 0; i-- {
		sRow := sessions[i]
		pct := 0.0
		if sRow.MaxScore > 0 {
			pct = round1((float64(sRow.Score) / float64(sRow.MaxScore)) * 100)
		}
		scoreTrend = append(scoreTrend, AnalyticsTrendPoint{
			UUID:        sRow.UUID,
			Title:       sRow.Title,
			Mode:        sRow.Mode,
			Score:       sRow.Score,
			MaxScore:    sRow.MaxScore,
			ScorePct:    pct,
			CompletedAt: sRow.CompletedAt,
		})
	}

	// 4. Recent 10 sessions
	recentLimit := len(sessions)
	if recentLimit > 10 {
		recentLimit = 10
	}
	recent := make([]AnalyticsRecentSession, 0, recentLimit)
	for i := 0; i < recentLimit; i++ {
		sRow := sessions[i]
		pct := 0.0
		if sRow.MaxScore > 0 {
			pct = round1((float64(sRow.Score) / float64(sRow.MaxScore)) * 100)
		}
		route := fmt.Sprintf("#/pembahasan/%s", sRow.UUID)
		if sRow.Mode == "drilling" {
			route = fmt.Sprintf("#/drilling/%s", sRow.UUID)
		}
		recent = append(recent, AnalyticsRecentSession{
			UUID:            sRow.UUID,
			Title:           sRow.Title,
			Mode:            sRow.Mode,
			QuestionCount:   sRow.QCount,
			Score:           sRow.Score,
			MaxScore:        sRow.MaxScore,
			AccuracyPct:     pct,
			DurationSeconds: sRow.DurSec,
			CompletedAt:     sRow.CompletedAt,
			ReviewRoute:     route,
		})
	}

	return &AnalyticsResponse{
		Scope:         scope,
		OfficialOnly:  officialOnly,
		Summary:       summary,
		Distribution:  dist,
		Strongest:     strongest,
		Weakest:       weakest,
		Focus:         focus,
		SubtestStats:  subtestStats,
		TopicStats:    topicStats,
		ScoreTrend:    scoreTrend,
		RecentSession: recent,
	}, nil
}

func round1(val float64) float64 {
	return math.Round(val*10) / 10
}
