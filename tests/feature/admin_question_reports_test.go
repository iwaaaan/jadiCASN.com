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

type AdminQuestionReportsTestSuite struct {
	suite.Suite
	tests.TestCase
}

func TestAdminQuestionReportsTestSuite(t *testing.T) {
	suite.Run(t, new(AdminQuestionReportsTestSuite))
}

func (s *AdminQuestionReportsTestSuite) SetupTest() {
	s.RefreshDatabase()
	s.Seed()
}

func (s *AdminQuestionReportsTestSuite) TestAdminListAndFixReportedQuestion() {
	// 1. Register participant & report question #1
	regResp, err := s.Http(s.T()).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/auth/register", jsonReader(s.T(), map[string]any{
			"name":     "Pelapor Uji",
			"email":    "pelapor@example.com",
			"password": "password123",
		}))
	s.Require().NoError(err)
	regResp.AssertCreated()

	var userAuth struct {
		Data struct {
			Token string `json:"token"`
		} `json:"data"`
	}
	s.Require().NoError(regResp.Bind(&userAuth))

	now := time.Now()
	q := models.Question{
		Subtest:         "TWK",
		QuestionText:    "Contoh soal awal",
		QuestionImages:    "[]",
		ExplanationText:   "Pembahasan awal",
		ExplanationImages: "[]",
		CreatedAt:       now,
		UpdatedAt:       now,
	}
	s.Require().NoError(facades.Orm().Query().Create(&q))
	s.Require().NoError(facades.Orm().Query().Create(&models.QuestionOption{
		QuestionID:   q.ID,
		OptionKey:    "A",
		OptionText:   "Opsi A awal",
		OptionImages: "[]",
		ScoreWeight:  5,
	}))

	repResp, err := s.Http(s.T()).
		WithToken(userAuth.Data.Token).
		WithHeader("Content-Type", "application/json").
		Post(fmt.Sprintf("/api/v1/questions/%d/report", q.ID), jsonReader(s.T(), map[string]any{
			"reason": "teks_typo",
			"notes":  "Ada spasi ganda pada tabel",
		}))
	s.Require().NoError(err)
	repResp.AssertCreated()

	var repBody struct {
		Data struct {
			ID uint `json:"id"`
		} `json:"data"`
	}
	s.Require().NoError(repResp.Bind(&repBody))

	// Non-admin cannot access admin question reports
	forbResp, err := s.Http(s.T()).WithToken(userAuth.Data.Token).Get("/api/v1/admin/question-reports")
	s.Require().NoError(err)
	forbResp.AssertForbidden()

	// 2. Login as admin
	adminLogin, err := s.Http(s.T()).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/auth/login", jsonReader(s.T(), map[string]any{
			"email":    "admin@maucasn.com",
			"password": "password123",
		}))
	s.Require().NoError(err)
	adminLogin.AssertOk()

	var adminAuth struct {
		Data struct {
			Token string `json:"token"`
		} `json:"data"`
	}
	s.Require().NoError(adminLogin.Bind(&adminAuth))

	// 3. List reports
	listResp, err := s.Http(s.T()).WithToken(adminAuth.Data.Token).Get("/api/v1/admin/question-reports")
	s.Require().NoError(err)
	listResp.AssertOk()

	// 4. Fix question & resolve open reports
	fixResp, err := s.Http(s.T()).
		WithToken(adminAuth.Data.Token).
		WithHeader("Content-Type", "application/json").
		Patch(fmt.Sprintf("/api/v1/admin/questions/%d", q.ID), jsonReader(s.T(), map[string]any{
			"subtest":          q.Subtest,
			"question_text":    "Soal diperbaiki<script>alert(1)</script>\n\n\n<table>\n<tr><td>A</td></tr>\n</table>",
			"explanation_text": "Pembahasan diperbaiki",
			"resolve_reports":  true,
			"options": []map[string]any{
				{"key": "A", "text": "Opsi A baru", "score_weight": 5},
			},
		}))
	s.Require().NoError(err)
	fixResp.AssertOk()

	var updatedQ models.Question
	s.Require().NoError(facades.Orm().Query().Where("id = ?", q.ID).First(&updatedQ))
	s.NotContains(updatedQ.QuestionText, "<script>")
	s.Contains(updatedQ.QuestionText, "<table><tr><td>A</td></tr></table>")

	var updatedRep models.QuestionReport
	s.Require().NoError(facades.Orm().Query().Where("id = ?", repBody.Data.ID).First(&updatedRep))
	s.Equal("resolved", updatedRep.Status)
}
