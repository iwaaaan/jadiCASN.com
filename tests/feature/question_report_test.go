package feature

import (
	"testing"
	"time"

	"github.com/stretchr/testify/suite"

	"goravel/app/facades"
	"goravel/app/models"
	"goravel/tests"
)

type QuestionReportTestSuite struct {
	suite.Suite
	tests.TestCase
}

func TestQuestionReportTestSuite(t *testing.T) {
	suite.Run(t, new(QuestionReportTestSuite))
}

func (s *QuestionReportTestSuite) SetupTest() {
	_, _ = facades.Orm().Query().Exec(`TRUNCATE TABLE question_reports, attempt_answers, attempts, assessment_questions, assessments, question_options, questions, import_batches, user_material_progress, users RESTART IDENTITY CASCADE`)
}

func (s *QuestionReportTestSuite) TestReportQuestionSuccessAndValidation() {
	now := time.Now()
	q := models.Question{
		Subtest:           "TWK",
		QuestionText:      "Soal contoh laporan",
		QuestionImages:    "[]",
		ExplanationText:   "Pembahasan",
		ExplanationImages: "[]",
		CreatedAt:         now,
		UpdatedAt:         now,
	}
	s.Require().NoError(facades.Orm().Query().Create(&q))

	regResp, err := s.Http(s.T()).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/auth/register", jsonReader(s.T(), map[string]any{
			"name":     "Pelapor Soal",
			"email":    "pelapor@example.com",
			"password": "password123",
		}))
	s.Require().NoError(err)
	var authEnv struct {
		Data struct {
			Token string `json:"token"`
		} `json:"data"`
	}
	s.Require().NoError(regResp.Bind(&authEnv))
	token := authEnv.Data.Token

	// Invalid reason rejected (422)
	badResp, err := s.Http(s.T()).
		WithToken(token).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/questions/1/report", jsonReader(s.T(), map[string]any{
			"reason": "tidak_valid",
		}))
	s.Require().NoError(err)
	badResp.AssertUnprocessableEntity()

	// Valid report persisted (201)
	okResp, err := s.Http(s.T()).
		WithToken(token).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/questions/1/report", jsonReader(s.T(), map[string]any{
			"reason": "gambar_rusak",
			"notes":  "Gambar grafik tidak tampil pada soal nomor 1",
		}))
	s.Require().NoError(err)
	okResp.AssertCreated()

	var count int64
	count, err = facades.Orm().Query().Model(&models.QuestionReport{}).Where("question_id = ? AND reason = ?", q.ID, "gambar_rusak").Count()
	s.Require().NoError(err)
	s.Equal(int64(1), count)
}
