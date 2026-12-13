package services

import (
	"math"
	"time"

	"goravel/app/facades"
)

type DashboardService struct {
	assessmentSvc *AssessmentService
	materialSvc   *MaterialService
}

func NewDashboardService() *DashboardService {
	return &DashboardService{
		assessmentSvc: NewAssessmentService(),
		materialSvc:   NewMaterialService(),
	}
}

type SubtestReadinessDTO struct {
	AvgScore     float64 `json:"avg_score"`
	PassingGrade int     `json:"passing_grade"`
	ReadyPercent int     `json:"ready_percent"`
}

type DashboardSummaryDTO struct {
	TotalCompleted      int                          `json:"total_completed"`
	TotalTryouts        int                          `json:"total_tryouts"`
	TotalDailyQuizzes   int                          `json:"total_daily_quizzes"`
	PassedCount         int                          `json:"passed_count"`
	AvgTryoutScore      float64                      `json:"avg_tryout_score"`
	HighestTryoutScore  int                          `json:"highest_tryout_score"`
	AvgDailyQuizScore   float64                      `json:"avg_daily_quiz_score"`
	ReadinessTWK        SubtestReadinessDTO          `json:"readiness_twk"`
	ReadinessTIU        SubtestReadinessDTO          `json:"readiness_tiu"`
	ReadinessTKP        SubtestReadinessDTO          `json:"readiness_tkp"`
	MaterialTotal       int                          `json:"material_total"`
	MaterialCompleted   int                          `json:"material_completed"`
	MaterialPercent     int                          `json:"material_percent"`
	TodayDailyQuiz      *AssessmentCatalogItemDTO    `json:"today_daily_quiz,omitempty"`
	RecentAttempts      []AttemptSummaryDTO          `json:"recent_attempts"`
}

func (s *DashboardService) GetSummary(userID uint, now time.Time) (*DashboardSummaryDTO, error) {
	// Fetch recent 5 attempts (also triggers lazy expiration of stale attempts)
	hist, err := s.assessmentSvc.ListHistory(userID, HistoryFilter{Page: 1, PerPage: 5}, now)
	if err != nil {
		return nil, err
	}

	type aggRow struct {
		TotalCompleted     int     `gorm:"column:total_completed"`
		TotalTryouts       int     `gorm:"column:total_tryouts"`
		TotalDailyQuizzes  int     `gorm:"column:total_daily_quizzes"`
		PassedCount        int     `gorm:"column:passed_count"`
		AvgTryoutScore     float64 `gorm:"column:avg_tryout_score"`
		HighestTryoutScore int     `gorm:"column:highest_tryout_score"`
		AvgDailyQuizScore  float64 `gorm:"column:avg_daily_quiz_score"`
		AvgTryoutTWK       float64 `gorm:"column:avg_tryout_twk"`
		AvgTryoutTIU       float64 `gorm:"column:avg_tryout_tiu"`
		AvgTryoutTKP       float64 `gorm:"column:avg_tryout_tkp"`
	}

	var rows []aggRow
	aggSQL := `
		SELECT
			COUNT(*) AS total_completed,
			COUNT(*) FILTER (WHERE ass.mode = 'cat_tryout') AS total_tryouts,
			COUNT(*) FILTER (WHERE ass.mode = 'daily_quiz') AS total_daily_quizzes,
			COUNT(*) FILTER (WHERE att.passed_pg = TRUE) AS passed_count,
			COALESCE(AVG(att.score_total) FILTER (WHERE ass.mode = 'cat_tryout'), 0) AS avg_tryout_score,
			COALESCE(MAX(att.score_total) FILTER (WHERE ass.mode = 'cat_tryout'), 0) AS highest_tryout_score,
			COALESCE(AVG(att.score_total) FILTER (WHERE ass.mode = 'daily_quiz'), 0) AS avg_daily_quiz_score,
			COALESCE(AVG(att.score_twk) FILTER (WHERE ass.mode = 'cat_tryout'), 0) AS avg_tryout_twk,
			COALESCE(AVG(att.score_tiu) FILTER (WHERE ass.mode = 'cat_tryout'), 0) AS avg_tryout_tiu,
			COALESCE(AVG(att.score_tkp) FILTER (WHERE ass.mode = 'cat_tryout'), 0) AS avg_tryout_tkp
		FROM attempts att
		JOIN assessments ass ON ass.id = att.assessment_id
		WHERE att.user_id = ? AND att.status = 'completed'
	`
	if err := facades.Orm().Query().Raw(aggSQL, userID).Scan(&rows); err != nil {
		return nil, err
	}
	var agg aggRow
	if len(rows) > 0 {
		agg = rows[0]
	}

	matStats, err := s.materialSvc.ListWithProgress(userID)
	if err != nil {
		return nil, err
	}

	var todayQuiz *AssessmentCatalogItemDTO
	if dq, dqErr := s.assessmentSvc.GetOrGenerateDailyQuiz(userID, now); dqErr == nil {
		todayQuiz = dq
	}

	round1 := func(v float64) float64 {
		return math.Round(v*10) / 10
	}
	readyPct := func(avg float64, pg int) int {
		if pg <= 0 {
			return 0
		}
		p := int(math.Round((avg / float64(pg)) * 100))
		if p > 100 {
			return 100
		}
		if p < 0 {
			return 0
		}
		return p
	}

	return &DashboardSummaryDTO{
		TotalCompleted:     agg.TotalCompleted,
		TotalTryouts:       agg.TotalTryouts,
		TotalDailyQuizzes:  agg.TotalDailyQuizzes,
		PassedCount:        agg.PassedCount,
		AvgTryoutScore:     round1(agg.AvgTryoutScore),
		HighestTryoutScore: agg.HighestTryoutScore,
		AvgDailyQuizScore:  round1(agg.AvgDailyQuizScore),
		ReadinessTWK: SubtestReadinessDTO{
			AvgScore:     round1(agg.AvgTryoutTWK),
			PassingGrade: 65,
			ReadyPercent: readyPct(agg.AvgTryoutTWK, 65),
		},
		ReadinessTIU: SubtestReadinessDTO{
			AvgScore:     round1(agg.AvgTryoutTIU),
			PassingGrade: 80,
			ReadyPercent: readyPct(agg.AvgTryoutTIU, 80),
		},
		ReadinessTKP: SubtestReadinessDTO{
			AvgScore:     round1(agg.AvgTryoutTKP),
			PassingGrade: 166,
			ReadyPercent: readyPct(agg.AvgTryoutTKP, 166),
		},
		MaterialTotal:     matStats.TotalTopics,
		MaterialCompleted: matStats.CompletedTopics,
		MaterialPercent:   matStats.ProgressPercent,
		TodayDailyQuiz:    todayQuiz,
		RecentAttempts:    hist.Items,
	}, nil
}
