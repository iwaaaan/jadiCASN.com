package feature

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"mime/multipart"
	"testing"
	"time"

	"github.com/stretchr/testify/suite"

	"goravel/app/facades"
	"goravel/database/seeders"
	"goravel/tests"
)

type AuthAndDashboardTestSuite struct {
	suite.Suite
	tests.TestCase
}

func TestAuthAndDashboardTestSuite(t *testing.T) {
	suite.Run(t, new(AuthAndDashboardTestSuite))
}

func (s *AuthAndDashboardTestSuite) SetupTest() {
	_, _ = facades.Orm().Query().Exec(`TRUNCATE TABLE attempt_answers, attempts, assessment_questions, assessments, question_options, questions, import_batches, user_material_progress, users RESTART IDENTITY CASCADE`)
	s.Seed(&seeders.MaterialSeeder{})
}

func jsonReader(t *testing.T, v any) *bytes.Reader {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatalf("marshal error: %v", err)
	}
	return bytes.NewReader(b)
}

func (s *AuthAndDashboardTestSuite) TestRegisterLoginMaskingAndDashboard() {
	// 1. Unauthenticated request to /api/v1/dashboard must return 401
	unauthResp, err := s.Http(s.T()).Get("/api/v1/dashboard")
	s.Require().NoError(err)
	unauthResp.AssertUnauthorized()
	s.NotEmpty(unauthResp.Headers().Get("X-Request-ID"))

	// 2. Register new user
	regResp, err := s.Http(s.T()).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/auth/register", jsonReader(s.T(), map[string]any{
			"name":     "Pejuang CASN",
			"email":    "pejuang@example.com",
			"password": "password123",
		}))
	s.Require().NoError(err)
	regResp.AssertCreated()

	var regEnvelope struct {
		Data struct {
			Token string `json:"token"`
			User  struct {
				Name         string `json:"name"`
				DisplayName  string `json:"display_name"`
				IsNameMasked bool   `json:"is_name_masked"`
			} `json:"user"`
		} `json:"data"`
	}
	s.Require().NoError(regResp.Bind(&regEnvelope))
	s.NotEmpty(regEnvelope.Data.Token)
	s.Equal("Pejuang CASN", regEnvelope.Data.User.DisplayName)
	s.False(regEnvelope.Data.User.IsNameMasked)

	// 3. Login with registered credentials
	loginResp, err := s.Http(s.T()).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/auth/login", jsonReader(s.T(), map[string]any{
			"email":    "pejuang@example.com",
			"password": "password123",
		}))
	s.Require().NoError(err)
	loginResp.AssertOk()

	var loginEnvelope struct {
		Data struct {
			Token string `json:"token"`
		} `json:"data"`
	}
	s.Require().NoError(loginResp.Bind(&loginEnvelope))
	s.NotEmpty(loginEnvelope.Data.Token)

	// 4. Enable privacy masking via PATCH /api/v1/me using latest login token
	patchResp, err := s.Http(s.T()).
		WithToken(loginEnvelope.Data.Token).
		WithHeader("Content-Type", "application/json").
		Patch("/api/v1/me", jsonReader(s.T(), map[string]any{
			"is_name_masked": true,
		}))
	s.Require().NoError(err)
	patchResp.AssertOk()

	var meEnvelope struct {
		Data struct {
			DisplayName  string `json:"display_name"`
			IsNameMasked bool   `json:"is_name_masked"`
		} `json:"data"`
	}
	s.Require().NoError(patchResp.Bind(&meEnvelope))
	s.True(meEnvelope.Data.IsNameMasked)
	s.Equal("Pe***SN", meEnvelope.Data.DisplayName)

	// 5. Dashboard summary works and reports seeded HOTS materials
	dashResp, err := s.Http(s.T()).
		WithToken(loginEnvelope.Data.Token).
		Get("/api/v1/dashboard")
	s.Require().NoError(err)
	dashResp.AssertOk()

	var dashEnvelope struct {
		Data struct {
			TotalCompleted int `json:"total_completed"`
			MaterialTotal  int `json:"material_total"`
		} `json:"data"`
	}
	s.Require().NoError(dashResp.Bind(&dashEnvelope))
	s.Equal(0, dashEnvelope.Data.TotalCompleted)
	s.GreaterOrEqual(dashEnvelope.Data.MaterialTotal, 8)
}

func (s *AuthAndDashboardTestSuite) TestProfileTargetInstansiAndAvatarLifecycle() {
	regResp, err := s.Http(s.T()).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/auth/register", jsonReader(s.T(), map[string]any{
			"name":            "Tester Profil",
			"email":           "profiltest@example.com",
			"target_instansi": "Kemenkeu",
			"password":        "password123",
		}))
	s.Require().NoError(err)
	regResp.AssertCreated()

	var regEnvelope struct {
		Data struct {
			Token string `json:"token"`
			User  struct {
				TargetInstansi string `json:"target_instansi"`
				AvatarURL      string `json:"avatar_url"`
			} `json:"user"`
		} `json:"data"`
	}
	s.Require().NoError(regResp.Bind(&regEnvelope))
	s.Equal("Kemenkeu", regEnvelope.Data.User.TargetInstansi)
	s.Equal("", regEnvelope.Data.User.AvatarURL)

	// Update target_instansi via PATCH /api/v1/me
	patchResp, err := s.Http(s.T()).
		WithToken(regEnvelope.Data.Token).
		WithHeader("Content-Type", "application/json").
		Patch("/api/v1/me", jsonReader(s.T(), map[string]any{
			"target_instansi": "BKN Pusat",
		}))
	s.Require().NoError(err)
	patchResp.AssertOk()

	var meEnvelope struct {
		Data struct {
			TargetInstansi string `json:"target_instansi"`
			AvatarURL      string `json:"avatar_url"`
		} `json:"data"`
	}
	s.Require().NoError(patchResp.Bind(&meEnvelope))
	s.Equal("BKN Pusat", meEnvelope.Data.TargetInstansi)

	// Reject non-image upload (422)
	var badBody bytes.Buffer
	badWriter := multipart.NewWriter(&badBody)
	badPart, err := badWriter.CreateFormFile("avatar", "evil.txt")
	s.Require().NoError(err)
	_, err = badPart.Write([]byte("not an image"))
	s.Require().NoError(err)
	s.Require().NoError(badWriter.Close())

	badResp, err := s.Http(s.T()).
		WithToken(regEnvelope.Data.Token).
		WithHeader("Content-Type", badWriter.FormDataContentType()).
		Post("/api/v1/me/avatar", &badBody)
	s.Require().NoError(err)
	badResp.AssertUnprocessableEntity()

	// Accept valid PNG upload (200)
	pngBytes, err := base64.StdEncoding.DecodeString("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=")
	s.Require().NoError(err)

	var okBody bytes.Buffer
	okWriter := multipart.NewWriter(&okBody)
	okPart, err := okWriter.CreateFormFile("avatar", "avatar.png")
	s.Require().NoError(err)
	_, err = okPart.Write(pngBytes)
	s.Require().NoError(err)
	s.Require().NoError(okWriter.Close())

	upResp, err := s.Http(s.T()).
		WithToken(regEnvelope.Data.Token).
		WithHeader("Content-Type", okWriter.FormDataContentType()).
		Post("/api/v1/me/avatar", &okBody)
	s.Require().NoError(err)
	upResp.AssertOk()
	s.Require().NoError(upResp.Bind(&meEnvelope))
	s.Contains(meEnvelope.Data.AvatarURL, "/storage/avatars/")

	// Delete avatar (200)
	delResp, err := s.Http(s.T()).
		WithToken(regEnvelope.Data.Token).
		Delete("/api/v1/me/avatar", nil)
	s.Require().NoError(err)
	delResp.AssertOk()
	s.Require().NoError(delResp.Bind(&meEnvelope))
	s.Equal("", meEnvelope.Data.AvatarURL)
}

func (s *AuthAndDashboardTestSuite) TestSingleActiveSessionRevokesPreviousDevice() {
	regResp, err := s.Http(s.T()).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/auth/register", jsonReader(s.T(), map[string]any{
			"name":     "Single Device User",
			"email":    "singledevice@example.com",
			"password": "password123",
		}))
	s.Require().NoError(err)
	regResp.AssertCreated()

	var firstAuth struct {
		Data struct {
			Token string `json:"token"`
		} `json:"data"`
	}
	s.Require().NoError(regResp.Bind(&firstAuth))
	s.NotEmpty(firstAuth.Data.Token)

	// Ensure distinct iat second for second device login
	time.Sleep(1100 * time.Millisecond)

	loginResp, err := s.Http(s.T()).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/auth/login", jsonReader(s.T(), map[string]any{
			"email":    "singledevice@example.com",
			"password": "password123",
		}))
	s.Require().NoError(err)
	loginResp.AssertOk()

	var secondAuth struct {
		Data struct {
			Token string `json:"token"`
		} `json:"data"`
	}
	s.Require().NoError(loginResp.Bind(&secondAuth))
	s.NotEmpty(secondAuth.Data.Token)
	s.NotEqual(firstAuth.Data.Token, secondAuth.Data.Token)

	// Device 1 token must be rejected with 401 SESSION_REVOKED
	oldMeResp, err := s.Http(s.T()).WithToken(firstAuth.Data.Token).Get("/api/v1/me")
	s.Require().NoError(err)
	oldMeResp.AssertUnauthorized()
	var errBody struct {
		Error struct {
			Code string `json:"code"`
		} `json:"error"`
	}
	s.Require().NoError(oldMeResp.Bind(&errBody))
	s.Equal("SESSION_REVOKED", errBody.Error.Code)

	// Device 1 cannot refresh either
	oldRefreshResp, err := s.Http(s.T()).WithToken(firstAuth.Data.Token).Post("/api/v1/auth/refresh", nil)
	s.Require().NoError(err)
	oldRefreshResp.AssertUnauthorized()

	// Device 2 token works normally
	newMeResp, err := s.Http(s.T()).WithToken(secondAuth.Data.Token).Get("/api/v1/me")
	s.Require().NoError(err)
	newMeResp.AssertOk()
}

func (s *AuthAndDashboardTestSuite) TestAuthProvidersAndGoogleOAuthFallback() {
	s.T().Setenv("GOOGLE_CLIENT_ID", "")
	s.T().Setenv("GOOGLE_CLIENT_SECRET", "")

	provResp, err := s.Http(s.T()).Get("/api/v1/auth/providers")
	s.Require().NoError(err)
	provResp.AssertOk()
	var provBody struct {
		Data struct {
			Google bool `json:"google"`
		} `json:"data"`
	}
	s.Require().NoError(provResp.Bind(&provBody))
	s.False(provBody.Data.Google)

	s.T().Setenv("GOOGLE_CLIENT_ID", "test-client-id")
	s.T().Setenv("GOOGLE_CLIENT_SECRET", "test-client-secret")

	provResp2, err := s.Http(s.T()).Get("/api/v1/auth/providers")
	s.Require().NoError(err)
	provResp2.AssertOk()
	s.Require().NoError(provResp2.Bind(&provBody))
	s.True(provBody.Data.Google)
}
