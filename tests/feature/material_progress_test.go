package feature

import (
	"testing"

	"github.com/stretchr/testify/suite"

	"goravel/app/facades"
	"goravel/app/services"
	"goravel/database/seeders"
	"goravel/tests"
)

type MaterialProgressTestSuite struct {
	suite.Suite
	tests.TestCase
}

func TestMaterialProgressTestSuite(t *testing.T) {
	suite.Run(t, new(MaterialProgressTestSuite))
}

func (s *MaterialProgressTestSuite) SetupTest() {
	_, _ = facades.Orm().Query().Exec(`TRUNCATE TABLE user_material_progress, users RESTART IDENTITY CASCADE`)
	s.Seed(&seeders.MaterialSeeder{})
}

func (s *MaterialProgressTestSuite) TestListAndToggleMaterialCompletion() {
	regResp, err := s.Http(s.T()).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/auth/register", jsonReader(s.T(), map[string]any{
			"name":     "pembaca materi",
			"email":    "materi@example.com",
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

	// 1. Initial list has 0 completed topics
	listResp, err := s.Http(s.T()).WithToken(token).Get("/api/v1/materials")
	s.Require().NoError(err)
	listResp.AssertOk()

	var listEnv struct {
		Data services.MaterialListResponse `json:"data"`
	}
	s.Require().NoError(listResp.Bind(&listEnv))
	s.GreaterOrEqual(listEnv.Data.TotalTopics, 8)
	s.Equal(0, listEnv.Data.CompletedTopics)

	firstSlug := listEnv.Data.Items[0].Slug

	// 2. Toggle complete -> true
	tog1, err := s.Http(s.T()).WithToken(token).Post("/api/v1/materials/"+firstSlug+"/toggle-complete", nil)
	s.Require().NoError(err)
	tog1.AssertOk()

	listResp2, err := s.Http(s.T()).WithToken(token).Get("/api/v1/materials")
	s.Require().NoError(err)
	s.Require().NoError(listResp2.Bind(&listEnv))
	s.Equal(1, listEnv.Data.CompletedTopics)

	// 3. Toggle complete again -> false
	tog2, err := s.Http(s.T()).WithToken(token).Post("/api/v1/materials/"+firstSlug+"/toggle-complete", nil)
	s.Require().NoError(err)
	tog2.AssertOk()

	listResp3, err := s.Http(s.T()).WithToken(token).Get("/api/v1/materials")
	s.Require().NoError(err)
	s.Require().NoError(listResp3.Bind(&listEnv))
	s.Equal(0, listEnv.Data.CompletedTopics)
}
