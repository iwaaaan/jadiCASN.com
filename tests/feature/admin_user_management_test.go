package feature

import (
	"fmt"
	"testing"

	"github.com/stretchr/testify/suite"

	"goravel/app/facades"
	"goravel/app/models"
	"goravel/tests"
)

type AdminUserManagementTestSuite struct {
	suite.Suite
	tests.TestCase
}

func TestAdminUserManagementTestSuite(t *testing.T) {
	suite.Run(t, new(AdminUserManagementTestSuite))
}

func (s *AdminUserManagementTestSuite) SetupTest() {
	s.RefreshDatabase()
	s.Seed()
}

func (s *AdminUserManagementTestSuite) TestAdminUserActivationAndEmailAllowlist() {
	// 1. Default registration_mode is open
	provResp, err := s.Http(s.T()).Get("/api/v1/auth/providers")
	s.Require().NoError(err)
	provResp.AssertOk()
	var provBody struct {
		Data struct {
			RegistrationMode string `json:"registration_mode"`
		} `json:"data"`
	}
	s.Require().NoError(provResp.Bind(&provBody))
	s.Equal("open", provBody.Data.RegistrationMode)

	// 2. Register regular participant
	regResp, err := s.Http(s.T()).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/auth/register", jsonReader(s.T(), map[string]any{
			"name":     "Peserta Uji",
			"email":    "pesertauji@example.com",
			"password": "password123",
		}))
	s.Require().NoError(err)
	regResp.AssertCreated()

	var userAuth struct {
		Data struct {
			Token string `json:"token"`
			User  struct {
				ID uint `json:"id"`
			} `json:"user"`
		} `json:"data"`
	}
	s.Require().NoError(regResp.Bind(&userAuth))

	// Non-admin cannot access admin endpoints
	forbResp, err := s.Http(s.T()).WithToken(userAuth.Data.Token).Get("/api/v1/admin/users")
	s.Require().NoError(err)
	forbResp.AssertForbidden()

	// 3. Login as seeded admin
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
			User  struct {
				ID uint `json:"id"`
			} `json:"user"`
		} `json:"data"`
	}
	s.Require().NoError(adminLogin.Bind(&adminAuth))

	// 4. Admin lists users
	listResp, err := s.Http(s.T()).WithToken(adminAuth.Data.Token).Get("/api/v1/admin/users")
	s.Require().NoError(err)
	listResp.AssertOk()

	// 5. Admin cannot deactivate self
	selfResp, err := s.Http(s.T()).
		WithToken(adminAuth.Data.Token).
		WithHeader("Content-Type", "application/json").
		Patch(fmt.Sprintf("/api/v1/admin/users/%d/status", adminAuth.Data.User.ID), jsonReader(s.T(), map[string]any{
			"is_active": false,
		}))
	s.Require().NoError(err)
	selfResp.AssertUnprocessableEntity()

	// 6. Admin deactivates participant -> active token and login are blocked
	deactResp, err := s.Http(s.T()).
		WithToken(adminAuth.Data.Token).
		WithHeader("Content-Type", "application/json").
		Patch(fmt.Sprintf("/api/v1/admin/users/%d/status", userAuth.Data.User.ID), jsonReader(s.T(), map[string]any{
			"is_active": false,
		}))
	s.Require().NoError(err)
	deactResp.AssertOk()

	blockedMe, err := s.Http(s.T()).WithToken(userAuth.Data.Token).Get("/api/v1/me")
	s.Require().NoError(err)
	blockedMe.AssertForbidden()

	blockedLogin, err := s.Http(s.T()).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/auth/login", jsonReader(s.T(), map[string]any{
			"email":    "pesertauji@example.com",
			"password": "password123",
		}))
	s.Require().NoError(err)
	blockedLogin.AssertForbidden()

	// 7. Admin reactivates participant -> login works again
	reactResp, err := s.Http(s.T()).
		WithToken(adminAuth.Data.Token).
		WithHeader("Content-Type", "application/json").
		Patch(fmt.Sprintf("/api/v1/admin/users/%d/status", userAuth.Data.User.ID), jsonReader(s.T(), map[string]any{
			"is_active": true,
		}))
	s.Require().NoError(err)
	reactResp.AssertOk()

	okLogin, err := s.Http(s.T()).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/auth/login", jsonReader(s.T(), map[string]any{
			"email":    "pesertauji@example.com",
			"password": "password123",
		}))
	s.Require().NoError(err)
	okLogin.AssertOk()

	// 8. Admin switches registration_mode to allowlist
	modeResp, err := s.Http(s.T()).
		WithToken(adminAuth.Data.Token).
		WithHeader("Content-Type", "application/json").
		Patch("/api/v1/admin/registration-settings", jsonReader(s.T(), map[string]any{
			"registration_mode": "allowlist",
		}))
	s.Require().NoError(err)
	modeResp.AssertOk()

	// Unlisted email cannot register
	denyReg, err := s.Http(s.T()).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/auth/register", jsonReader(s.T(), map[string]any{
			"name":     "Blocked User",
			"email":    "unlisted@example.com",
			"password": "password123",
		}))
	s.Require().NoError(err)
	denyReg.AssertForbidden()

	// Admin adds email to allowlist
	addAllowResp, err := s.Http(s.T()).
		WithToken(adminAuth.Data.Token).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/admin/allowed-emails", jsonReader(s.T(), map[string]any{
			"raw":  "invited@example.com",
			"note": "Batch 1",
		}))
	s.Require().NoError(err)
	addAllowResp.AssertCreated()

	// Invited email can register
	okReg, err := s.Http(s.T()).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/auth/register", jsonReader(s.T(), map[string]any{
			"name":     "Invited User",
			"email":    "invited@example.com",
			"password": "password123",
		}))
	s.Require().NoError(err)
	okReg.AssertCreated()

	// Verify DB record exists
	var created models.User
	s.Require().NoError(facades.Orm().Query().Where("email = ?", "invited@example.com").First(&created))
	s.True(created.IsActive)

	// 9. Switch registration_mode back to open
	reopenResp, err := s.Http(s.T()).
		WithToken(adminAuth.Data.Token).
		WithHeader("Content-Type", "application/json").
		Patch("/api/v1/admin/registration-settings", jsonReader(s.T(), map[string]any{
			"registration_mode": "open",
		}))
	s.Require().NoError(err)
	reopenResp.AssertOk()
}
