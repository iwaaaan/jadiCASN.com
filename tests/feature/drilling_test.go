package feature

import (
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/suite"

	"goravel/app/facades"
	"goravel/app/models"
	"goravel/tests"
)

type DrillingTestSuite struct {
	suite.Suite
	tests.TestCase
}

func TestDrillingTestSuite(t *testing.T) {
	suite.Run(t, new(DrillingTestSuite))
}

func (s *DrillingTestSuite) SetupTest() {
	_, _ = facades.Orm().Query().Exec(`TRUNCATE TABLE drilling_items, drilling_sessions, question_reports, attempt_answers, attempts, assessment_questions, assessments, question_options, questions, import_batches, user_material_progress, users RESTART IDENTITY CASCADE`)
}

func (s *DrillingTestSuite) registerUser(name, email string) string {
	resp, err := s.Http(s.T()).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/auth/register", jsonReader(s.T(), map[string]any{
			"name":     name,
			"email":    email,
			"password": "password123",
		}))
	s.Require().NoError(err)
	var env struct {
		Data struct {
			Token string `json:"token"`
		} `json:"data"`
	}
	s.Require().NoError(resp.Bind(&env))
	s.Require().NotEmpty(env.Data.Token)
	return env.Data.Token
}

func (s *DrillingTestSuite) seedDrillingQuestions() {
	now := time.Now().UTC()
	specs := []struct {
		subtest  string
		category string
		text     string
		correct  string
	}{
		{"TWK", "Nasionalisme", "Soal TWK Nasionalisme 1", "A"},
		{"TWK", "Nasionalisme", "Soal TWK Nasionalisme 2", "B"},
		{"TWK", "Pilar Negara", "Soal TWK Pilar Negara 1", "C"},
		{"TWK", "Pilar Negara", "Soal TWK Pilar Negara 2", "D"},
		{"TWK", "Integritas", "Soal TWK Integritas 1", "E"},
		{"TIU", "Numerik", "Soal TIU Numerik 1", "A"},
		{"TKP", "Pelayanan Publik", "Soal TKP Pelayanan 1", "C"},
	}

	for idx, sp := range specs {
		q := models.Question{
			Subtest:           sp.subtest,
			Category:          sp.category,
			QuestionText:      sp.text,
			QuestionImages:    "[]",
			ExplanationText:   fmt.Sprintf("Pembahasan rahasia soal %d", idx+1),
			ExplanationImages: "[]",
			CreatedAt:         now,
			UpdatedAt:         now,
		}
		s.Require().NoError(facades.Orm().Query().Create(&q))

		for optIdx, key := range []string{"A", "B", "C", "D", "E"} {
			weight := 0
			if sp.subtest == "TKP" {
				if key == sp.correct {
					weight = 5
				} else {
					weight = (optIdx % 4) + 1
				}
			} else if key == sp.correct {
				weight = 5
			}
			opt := models.QuestionOption{
				QuestionID:   q.ID,
				OptionKey:    key,
				OptionText:   fmt.Sprintf("Opsi %s untuk soal %d", key, idx+1),
				OptionImages: "[]",
				ScoreWeight:  weight,
			}
			s.Require().NoError(facades.Orm().Query().Create(&opt))
		}
	}
}

func (s *DrillingTestSuite) TestDrillingLifecycleAndSecurity() {
	s.seedDrillingQuestions()
	token := s.registerUser("Peserta Drilling", "drilling1@example.com")
	otherToken := s.registerUser("Peserta Lain", "drilling2@example.com")

	// 1. Topics endpoint
	topicsResp, err := s.Http(s.T()).WithToken(token).Get("/api/v1/drilling/topics")
	s.Require().NoError(err)
	topicsResp.AssertOk()

	var topicsEnv struct {
		Data struct {
			TotalQuestions int            `json:"total_questions"`
			SubtestCounts  map[string]int `json:"subtest_counts"`
			Topics         []struct {
				Subtest  string `json:"subtest"`
				Category string `json:"category"`
				Count    int    `json:"count"`
			} `json:"topics"`
		} `json:"data"`
	}
	s.Require().NoError(topicsResp.Bind(&topicsEnv))
	s.Equal(7, topicsEnv.Data.TotalQuestions)
	s.Equal(5, topicsEnv.Data.SubtestCounts["TWK"])

	// 2. Create custom drilling session (5 TWK questions, 10 minutes)
	createResp, err := s.Http(s.T()).
		WithToken(token).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/drilling/sessions", jsonReader(s.T(), map[string]any{
			"subtest":          "TWK",
			"category":         "",
			"source_mode":      "random",
			"question_count":   5,
			"duration_minutes": 10,
		}))
	s.Require().NoError(err)
	createResp.AssertCreated()

	rawCreateBody, err := createResp.Content()
	s.Require().NoError(err)
	s.False(strings.Contains(rawCreateBody, "Pembahasan rahasia"), "explanation must not leak before submit")
	s.False(strings.Contains(rawCreateBody, "score_weight"), "score_weight must not leak before submit")

	var detailEnv struct {
		Data struct {
			Session struct {
				UUID          string `json:"uuid"`
				Status        string `json:"status"`
				QuestionCount int    `json:"question_count"`
				MaxScore      int    `json:"max_score"`
			} `json:"session"`
			RemainingSeconds int `json:"remaining_seconds"`
			Questions        []struct {
				QuestionID uint   `json:"question_id"`
				Subtest    string `json:"subtest"`
			} `json:"questions"`
		} `json:"data"`
	}
	s.Require().NoError(createResp.Bind(&detailEnv))
	sessUUID := detailEnv.Data.Session.UUID
	s.NotEmpty(sessUUID)
	s.Equal("in_progress", detailEnv.Data.Session.Status)
	s.Equal(5, detailEnv.Data.Session.QuestionCount)
	s.Equal(25, detailEnv.Data.Session.MaxScore)
	s.Len(detailEnv.Data.Questions, 5)
	s.Greater(detailEnv.Data.RemainingSeconds, 500)

	// 3. Another user cannot access this session
	forbiddenResp, err := s.Http(s.T()).WithToken(otherToken).Get("/api/v1/drilling/sessions/" + sessUUID)
	s.Require().NoError(err)
	forbiddenResp.AssertForbidden()

	// 4. Save answer for first question
	firstQID := detailEnv.Data.Questions[0].QuestionID
	saveResp, err := s.Http(s.T()).
		WithToken(token).
		WithHeader("Content-Type", "application/json").
		Patch("/api/v1/drilling/sessions/"+sessUUID+"/answers", jsonReader(s.T(), map[string]any{
			"answers": []map[string]any{
				{
					"question_id":     firstQID,
					"selected_option": "A",
					"is_marked_doubt": true,
				},
			},
		}))
	s.Require().NoError(err)
	saveResp.AssertOk()

	// 5. Submit drilling session
	submitResp, err := s.Http(s.T()).
		WithToken(token).
		Post("/api/v1/drilling/sessions/"+sessUUID+"/submit", nil)
	s.Require().NoError(err)
	submitResp.AssertOk()

	var reviewEnv struct {
		Data struct {
			Session struct {
				Status   string `json:"status"`
				MaxScore int    `json:"max_score"`
			} `json:"session"`
			AnsweredCount     int `json:"answered_count"`
			CategoryBreakdown []struct {
				Category string `json:"category"`
				Total    int    `json:"total"`
			} `json:"category_breakdown"`
			Items []struct {
				QuestionID      uint   `json:"question_id"`
				ExplanationText string `json:"explanation_text"`
			} `json:"items"`
		} `json:"data"`
	}
	s.Require().NoError(submitResp.Bind(&reviewEnv))
	s.Equal("completed", reviewEnv.Data.Session.Status)
	s.Equal(1, reviewEnv.Data.AnsweredCount)
	s.NotEmpty(reviewEnv.Data.CategoryBreakdown)
	s.Len(reviewEnv.Data.Items, 5)
	s.Contains(reviewEnv.Data.Items[0].ExplanationText, "Pembahasan rahasia")

	// 6. Review endpoint works after completion
	revResp, err := s.Http(s.T()).WithToken(token).Get("/api/v1/drilling/sessions/" + sessUUID + "/review")
	s.Require().NoError(err)
	revResp.AssertOk()
}
