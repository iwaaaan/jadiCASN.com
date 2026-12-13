package feature

import (
	"testing"

	"github.com/stretchr/testify/suite"

	"goravel/app/facades"
	"goravel/tests"
)

type SupportTestSuite struct {
	suite.Suite
	tests.TestCase
}

func TestSupportTestSuite(t *testing.T) {
	suite.Run(t, new(SupportTestSuite))
}

func (s *SupportTestSuite) SetupTest() {
	_, _ = facades.Orm().Query().Exec(`TRUNCATE TABLE support_tickets, users RESTART IDENTITY CASCADE`)
}

func (s *SupportTestSuite) TestCreateAndListTicketsAndFeedback() {
	regResp, err := s.Http(s.T()).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/auth/register", jsonReader(s.T(), map[string]any{
			"name":     "Support Tester",
			"email":    "support@example.com",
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

	// Invalid type rejected
	badResp, err := s.Http(s.T()).
		WithToken(token).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/support", jsonReader(s.T(), map[string]any{
			"type":    "unknown",
			"subject": "Judul",
			"message": "Isi",
		}))
	s.Require().NoError(err)
	badResp.AssertUnprocessableEntity()

	// Create ticket
	ticketResp, err := s.Http(s.T()).
		WithToken(token).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/support", jsonReader(s.T(), map[string]any{
			"type":     "ticket",
			"category": "Akun",
			"subject":  "Gagal ganti foto profil",
			"message":  "Saat upload PNG muncul error jaringan.",
		}))
	s.Require().NoError(err)
	ticketResp.AssertCreated()

	// Create feedback
	fbResp, err := s.Http(s.T()).
		WithToken(token).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/support", jsonReader(s.T(), map[string]any{
			"type":    "feedback",
			"subject": "Tambahkan mode malam di runner",
			"message": "Supaya mata tidak lelah saat latihan malam.",
		}))
	s.Require().NoError(err)
	fbResp.AssertCreated()

	// List tickets only returns 1
	listTickets, err := s.Http(s.T()).WithToken(token).Get("/api/v1/support?type=ticket")
	s.Require().NoError(err)
	listTickets.AssertOk()
	var listEnv struct {
		Data struct {
			Items []struct {
				Type    string `json:"type"`
				Subject string `json:"subject"`
			} `json:"items"`
		} `json:"data"`
	}
	s.Require().NoError(listTickets.Bind(&listEnv))
	s.Len(listEnv.Data.Items, 1)
	s.Equal("ticket", listEnv.Data.Items[0].Type)
}
