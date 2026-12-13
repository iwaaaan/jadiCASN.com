package feature

import (
	"fmt"
	"testing"
	"time"

	"github.com/stretchr/testify/suite"

	"goravel/app/facades"
	"goravel/app/models"
	"goravel/tests"
)

type AnalyticsTestSuite struct {
	suite.Suite
	tests.TestCase
}

func TestAnalyticsTestSuite(t *testing.T) {
	suite.Run(t, new(AnalyticsTestSuite))
}

func (s *AnalyticsTestSuite) SetupTest() {
	_, _ = facades.Orm().Query().Exec(`TRUNCATE TABLE drilling_items, drilling_sessions, question_reports, attempt_answers, attempts, assessment_questions, assessments, question_options, questions, import_batches, user_material_progress, users RESTART IDENTITY CASCADE`)
}

func (s *AnalyticsTestSuite) TestAnalyticsAggregationAndScopes() {
	now := time.Now().UTC()

	// Seed 3 questions across TWK, TIU, TKP
	qSpecs := []struct {
		subtest  string
		category string
		correct  string
	}{
		{"TWK", "Nasionalisme", "A"},
		{"TIU", "Numerik", "B"},
		{"TKP", "Pelayanan Publik", "C"},
	}

	var qIDs []uint
	for idx, sp := range qSpecs {
		q := models.Question{
			Subtest:           sp.subtest,
			Category:          sp.category,
			QuestionText:      fmt.Sprintf("Soal Analitik %d", idx+1),
			QuestionImages:    "[]",
			ExplanationText:   "Pembahasan",
			ExplanationImages: "[]",
			CreatedAt:         now,
			UpdatedAt:         now,
		}
		s.Require().NoError(facades.Orm().Query().Create(&q))
		qIDs = append(qIDs, q.ID)

		for _, key := range []string{"A", "B", "C", "D", "E"} {
			w := 0
			if sp.subtest == "TKP" {
				if key == sp.correct {
					w = 5
				} else if key == "A" {
					w = 3
				} else {
					w = 1
				}
			} else if key == sp.correct {
				w = 5
			}
			opt := models.QuestionOption{
				QuestionID:   q.ID,
				OptionKey:    key,
				OptionText:   "Opsi " + key,
				OptionImages: "[]",
				ScoreWeight:  w,
			}
			s.Require().NoError(facades.Orm().Query().Create(&opt))
		}
	}

	// Register user
	regResp, err := s.Http(s.T()).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/auth/register", jsonReader(s.T(), map[string]any{
			"name":     "Analitik User",
			"email":    "analitik@example.com",
			"password": "password123",
		}))
	s.Require().NoError(err)
	var authEnv struct {
		Data struct {
			Token string `json:"token"`
			User  struct {
				ID uint `json:"id"`
			} `json:"user"`
		} `json:"data"`
	}
	s.Require().NoError(regResp.Bind(&authEnv))
	token := authEnv.Data.Token
	userID := authEnv.Data.User.ID

	// 1. Empty state check
	emptyResp, err := s.Http(s.T()).WithToken(token).Get("/api/v1/analytics")
	s.Require().NoError(err)
	emptyResp.AssertOk()

	var emptyEnv struct {
		Data struct {
			Summary struct {
				CompletedSessions int `json:"completed_sessions"`
			} `json:"summary"`
			Focus struct {
				HasData bool `json:"has_data"`
			} `json:"focus"`
		} `json:"data"`
	}
	s.Require().NoError(emptyResp.Bind(&emptyEnv))
	s.Equal(0, emptyEnv.Data.Summary.CompletedSessions)
	s.False(emptyEnv.Data.Focus.HasData)

	// 2. Seed completed CAT tryout + completed drilling session
	ass := models.Assessment{
		Slug:            "tryout-analitik-1",
		Title:           "Tryout Analitik 1",
		Mode:            "cat_tryout",
		DurationSeconds: 6000,
		QuestionCount:   3,
		IsPublished:     true,
		CreatedAt:       now,
		UpdatedAt:       now,
	}
	s.Require().NoError(facades.Orm().Query().Create(&ass))

	for i, qID := range qIDs {
		aq := models.AssessmentQuestion{
			AssessmentID: ass.ID,
			QuestionID:   qID,
			SeqNo:        i + 1,
		}
		s.Require().NoError(facades.Orm().Query().Create(&aq))
	}

	compTime := now.Add(-20 * time.Minute)
	att := models.Attempt{
		UUID:              "11111111-1111-4111-8111-111111111111",
		UserID:            userID,
		AssessmentID:      ass.ID,
		Status:            "completed",
		IsOfficialRanking: true,
		StartedAt:         now.Add(-30 * time.Minute),
		ExpiresAt:         now.Add(70 * time.Minute),
		CompletedAt:       &compTime,
		ScoreTWK:          5,
		ScoreTIU:          0,
		ScoreTKP:          3,
		ScoreTotal:        8,
		CreatedAt:         now,
		UpdatedAt:         now,
	}
	s.Require().NoError(facades.Orm().Query().Create(&att))

	selA := "A"
	s.Require().NoError(facades.Orm().Query().Create(&models.AttemptAnswer{
		AttemptID:      att.ID,
		QuestionID:     qIDs[0],
		SelectedOption: &selA,
		ScoreAwarded:   5,
		UpdatedAt:      compTime,
	}))
	s.Require().NoError(facades.Orm().Query().Create(&models.AttemptAnswer{
		AttemptID:      att.ID,
		QuestionID:     qIDs[2],
		SelectedOption: &selA,
		ScoreAwarded:   3,
		UpdatedAt:      compTime,
	}))

	// Drilling session (TIU Numerik correct)
	subTime := now.Add(-5 * time.Minute)
	ds := models.DrillingSession{
		UUID:            "22222222-2222-4222-8222-222222222222",
		UserID:          userID,
		Subtest:         "TIU",
		Category:        "Numerik",
		SourceMode:      "random",
		QuestionCount:   1,
		DurationSeconds: 600,
		Status:          "completed",
		StartedAt:       now.Add(-10 * time.Minute),
		ExpiresAt:       now,
		SubmittedAt:     &subTime,
		CorrectCount:    1,
		TotalScore:      5,
		MaxScore:        5,
		CreatedAt:       now,
		UpdatedAt:       now,
	}
	s.Require().NoError(facades.Orm().Query().Create(&ds))

	selB := "B"
	s.Require().NoError(facades.Orm().Query().Create(&models.DrillingItem{
		DrillingSessionID: ds.ID,
		QuestionID:        qIDs[1],
		SortOrder:         1,
		SelectedOption:    &selB,
		IsCorrect:         true,
		ScoreEarned:       5,
		AnsweredAt:        &subTime,
	}))

	// 3. Verify unified analytics
	fullResp, err := s.Http(s.T()).WithToken(token).Get("/api/v1/analytics")
	s.Require().NoError(err)
	fullResp.AssertOk()

	var fullEnv struct {
		Data struct {
			Summary struct {
				CompletedSessions int `json:"completed_sessions"`
				TotalTryouts      int `json:"total_tryouts"`
				TotalDrilling     int `json:"total_drilling"`
				HighestScore      int `json:"highest_score"`
			} `json:"summary"`
			Distribution struct {
				TotalQuestions int `json:"total_questions"`
				CorrectCount   int `json:"correct_count"`
				WrongCount     int `json:"wrong_count"`
				Unanswered     int `json:"unanswered_count"`
			} `json:"distribution"`
			Focus struct {
				HasData bool `json:"has_data"`
			} `json:"focus"`
			ScoreTrend []struct {
				Mode string `json:"mode"`
			} `json:"score_trend"`
		} `json:"data"`
	}
	s.Require().NoError(fullResp.Bind(&fullEnv))
	s.Equal(2, fullEnv.Data.Summary.CompletedSessions)
	s.Equal(1, fullEnv.Data.Summary.TotalTryouts)
	s.Equal(1, fullEnv.Data.Summary.TotalDrilling)
	s.Equal(8, fullEnv.Data.Summary.HighestScore)
	s.Equal(4, fullEnv.Data.Distribution.TotalQuestions)
	s.Equal(2, fullEnv.Data.Distribution.CorrectCount)
	s.Equal(1, fullEnv.Data.Distribution.WrongCount)
	s.Equal(1, fullEnv.Data.Distribution.Unanswered)
	s.True(fullEnv.Data.Focus.HasData)
	s.Len(fullEnv.Data.ScoreTrend, 2)

	// 4. Verify drilling scope filter
	drillResp, err := s.Http(s.T()).WithToken(token).Get("/api/v1/analytics?scope=drilling")
	s.Require().NoError(err)
	drillResp.AssertOk()
	s.Require().NoError(drillResp.Bind(&fullEnv))
	s.Equal(1, fullEnv.Data.Summary.CompletedSessions)
	s.Equal(0, fullEnv.Data.Summary.TotalTryouts)
	s.Equal(1, fullEnv.Data.Summary.TotalDrilling)
}
