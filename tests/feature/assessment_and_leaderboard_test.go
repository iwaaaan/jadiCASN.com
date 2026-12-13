package feature

import (
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/suite"

	"goravel/app/facades"
	"goravel/app/models"
	"goravel/app/services"
	"goravel/tests"
)

type AssessmentAndLeaderboardTestSuite struct {
	suite.Suite
	tests.TestCase
}

func TestAssessmentAndLeaderboardTestSuite(t *testing.T) {
	suite.Run(t, new(AssessmentAndLeaderboardTestSuite))
}

func (s *AssessmentAndLeaderboardTestSuite) SetupTest() {
	_, _ = facades.Orm().Query().Exec(`TRUNCATE TABLE attempt_answers, attempts, assessment_questions, assessments, question_options, questions, import_batches, user_material_progress, users RESTART IDENTITY CASCADE`)
}

func (s *AssessmentAndLeaderboardTestSuite) seedMiniCatAssessment(slug string) []models.Question {
	now := time.Now()
	questions := []models.Question{
		{Subtest: "TWK", QuestionText: "Soal TWK 1", QuestionImages: "[]", ExplanationText: "Pembahasan Rahasia TWK", ExplanationImages: "[]", CreatedAt: now, UpdatedAt: now},
		{Subtest: "TIU", QuestionText: "Soal TIU 1", QuestionImages: "[]", ExplanationText: "Pembahasan Rahasia TIU", ExplanationImages: "[]", CreatedAt: now, UpdatedAt: now},
		{Subtest: "TKP", QuestionText: "Soal TKP 1", QuestionImages: "[]", ExplanationText: "Pembahasan Rahasia TKP", ExplanationImages: "[]", CreatedAt: now, UpdatedAt: now},
	}

	for i := range questions {
		s.Require().NoError(facades.Orm().Query().Create(&questions[i]))
		for idx, key := range []string{"A", "B", "C", "D", "E"} {
			weight := 0
			if questions[i].Subtest == "TKP" {
				weight = idx + 1 // A=1, B=2, C=3, D=4, E=5
			} else if key == "E" {
				weight = 5
			}
			opt := models.QuestionOption{
				QuestionID:   questions[i].ID,
				OptionKey:    key,
				OptionText:   fmt.Sprintf("Pilihan %s", key),
				OptionImages: "[]",
				ScoreWeight:  weight,
			}
			s.Require().NoError(facades.Orm().Query().Create(&opt))
		}
	}

	ass := models.Assessment{
		Slug:            slug,
		Title:           "Tryout CAT Mini",
		Mode:            models.AssessmentModeCatTryout,
		DurationSeconds: 600,
		QuestionCount:   3,
		PgTWK:           5,
		PgTIU:           5,
		PgTKP:           4,
		IsPublished:     true,
		CreatedAt:       now,
		UpdatedAt:       now,
	}
	s.Require().NoError(facades.Orm().Query().Create(&ass))

	for idx, q := range questions {
		link := models.AssessmentQuestion{
			AssessmentID: ass.ID,
			QuestionID:   q.ID,
			SeqNo:        idx + 1,
		}
		s.Require().NoError(facades.Orm().Query().Create(&link))
	}
	return questions
}

func (s *AssessmentAndLeaderboardTestSuite) registerUser(name, email string, mask bool) string {
	resp, err := s.Http(s.T()).
		WithHeader("Content-Type", "application/json").
		Post("/api/v1/auth/register", jsonReader(s.T(), map[string]any{
			"name":     name,
			"email":    email,
			"password": "password123",
		}))
	s.Require().NoError(err)
	resp.AssertCreated()

	var env struct {
		Data struct {
			Token string `json:"token"`
		} `json:"data"`
	}
	s.Require().NoError(resp.Bind(&env))

	if mask {
		pResp, pErr := s.Http(s.T()).
			WithToken(env.Data.Token).
			WithHeader("Content-Type", "application/json").
			Patch("/api/v1/me", jsonReader(s.T(), map[string]any{"is_name_masked": true}))
		s.Require().NoError(pErr)
		pResp.AssertOk()
	}
	return env.Data.Token
}

func (s *AssessmentAndLeaderboardTestSuite) TestAntiScrapingScoringRetestAndBKNTieBreaker() {
	qs := s.seedMiniCatAssessment("cat-mini-1")
	tokenA := s.registerUser("Andi Pratama", "andi@example.com", true)
	tokenB := s.registerUser("Budi Santoso", "budi@example.com", false)

	// 1. Start attempt for User A
	startResp, err := s.Http(s.T()).
		WithToken(tokenA).
		Post("/api/v1/assessments/cat-mini-1/attempts", nil)
	s.Require().NoError(err)
	startResp.AssertOk()

	rawStartContent, err := startResp.Content()
	s.Require().NoError(err)
	// Anti-scraping check: active exam payload MUST NOT leak score_weight or explanation
	s.False(strings.Contains(rawStartContent, "score_weight"))
	s.False(strings.Contains(rawStartContent, "Pembahasan Rahasia"))

	var startEnv struct {
		Data struct {
			UUID string `json:"uuid"`
		} `json:"data"`
	}
	s.Require().NoError(startResp.Bind(&startEnv))
	attemptA1 := startEnv.Data.UUID

	// 2. Accessing /review while in_progress must return 403 Forbidden
	prematureRev, err := s.Http(s.T()).
		WithToken(tokenA).
		Get("/api/v1/attempts/" + attemptA1 + "/review")
	s.Require().NoError(err)
	prematureRev.AssertForbidden()

	// 3. Batch UPSERT answers for User A: TWK=E(5), TIU=E(5), TKP=D(4) -> Total 14, PassedPG=true
	saveResp, err := s.Http(s.T()).
		WithToken(tokenA).
		WithHeader("Content-Type", "application/json").
		Patch("/api/v1/attempts/"+attemptA1+"/answers", jsonReader(s.T(), map[string]any{
			"answers": []map[string]any{
				{"question_id": qs[0].ID, "selected_option": "E", "is_doubtful": false},
				{"question_id": qs[1].ID, "selected_option": "E", "is_doubtful": true},
				{"question_id": qs[2].ID, "selected_option": "D", "is_doubtful": false},
			},
		}))
	s.Require().NoError(err)
	saveResp.AssertOk()

	// Submit User A's first attempt
	subResp, err := s.Http(s.T()).
		WithToken(tokenA).
		Post("/api/v1/attempts/"+attemptA1+"/submit", nil)
	s.Require().NoError(err)
	subResp.AssertOk()

	var subEnv struct {
		Data services.AttemptSummaryDTO `json:"data"`
	}
	s.Require().NoError(subResp.Bind(&subEnv))
	s.True(subEnv.Data.IsOfficialRanking)
	s.True(subEnv.Data.PassedPG)
	s.Equal(5, subEnv.Data.ScoreTWK)
	s.Equal(5, subEnv.Data.ScoreTIU)
	s.Equal(4, subEnv.Data.ScoreTKP)
	s.Equal(14, subEnv.Data.ScoreTotal)

	// Review is now unlocked after completion
	revResp, err := s.Http(s.T()).
		WithToken(tokenA).
		Get("/api/v1/attempts/" + attemptA1 + "/review")
	s.Require().NoError(err)
	revResp.AssertOk()
	revBody, _ := revResp.Content()
	s.True(strings.Contains(revBody, "Pembahasan Rahasia TKP"))

	// 4. User A takes a RE-TEST and gets a higher score (15), which MUST NOT alter official leaderboard score (14)
	retestStart, err := s.Http(s.T()).WithToken(tokenA).Post("/api/v1/assessments/cat-mini-1/attempts", nil)
	s.Require().NoError(err)
	var retestEnv struct {
		Data struct {
			UUID string `json:"uuid"`
		} `json:"data"`
	}
	s.Require().NoError(retestStart.Bind(&retestEnv))
	s.NotEqual(attemptA1, retestEnv.Data.UUID)

	_, err = s.Http(s.T()).WithToken(tokenA).WithHeader("Content-Type", "application/json").
		Patch("/api/v1/attempts/"+retestEnv.Data.UUID+"/answers", jsonReader(s.T(), []map[string]any{
			{"question_id": qs[0].ID, "selected_option": "E"},
			{"question_id": qs[1].ID, "selected_option": "E"},
			{"question_id": qs[2].ID, "selected_option": "E"},
		}))
	s.Require().NoError(err)

	retestSub, err := s.Http(s.T()).WithToken(tokenA).Post("/api/v1/attempts/"+retestEnv.Data.UUID+"/submit", nil)
	s.Require().NoError(err)
	var retestSubEnv struct {
		Data services.AttemptSummaryDTO `json:"data"`
	}
	s.Require().NoError(retestSub.Bind(&retestSubEnv))
	s.False(retestSubEnv.Data.IsOfficialRanking)
	s.Equal(15, retestSubEnv.Data.ScoreTotal)

	// 5. User B completes 1st attempt with SAME total=14? Let's test BKN tie-breaker:
	// Give User B: TWK=E(5), TIU=A(0), TKP=E(5) -> Total 10 (PassedPG=false) vs another user C with Total 14 & higher TKP!
	tokenC := s.registerUser("Citra Dewi", "citra@example.com", false)
	// Adjust PG of cat-mini-1 to PgTIU=0 so User C can get TWK=5, TIU=4? Wait: TIU is 0 or 5, so let's add 1 more TKP or adjust User C to TWK=0(PgTWK=0), TIU=5, TKP=5 vs User A!
	// Even simpler: update PgTWK=0 on cat-mini-1 before User B submits, and give User B: TWK=A(0), TIU=E(5), TKP=E(5) -> Total 10, while User C gets TWK=E(5), TIU=E(5), TKP=E(5) -> Total 15!
	// Wait — to test exact SAME total score tie-broken by TKP:
	// SetUser B's official attempt directly via SQL with PassedPG=true, ScoreTotal=14, ScoreTKP=5, ScoreTIU=5, ScoreTWK=4 vs User A (PassedPG=true, ScoreTotal=14, ScoreTKP=4, ScoreTIU=5, ScoreTWK=5)!
	bStart, err := s.Http(s.T()).WithToken(tokenB).Post("/api/v1/assessments/cat-mini-1/attempts", nil)
	s.Require().NoError(err)
	var bStartEnv struct {
		Data struct {
			UUID string `json:"uuid"`
		} `json:"data"`
	}
	s.Require().NoError(bStart.Bind(&bStartEnv))
	_, _ = s.Http(s.T()).WithToken(tokenB).Post("/api/v1/attempts/"+bStartEnv.Data.UUID+"/submit", nil)
	_, err = facades.Orm().Query().Exec(`
		UPDATE attempts
		SET passed_pg = TRUE, score_total = 14, score_tkp = 5, score_tiu = 5, score_twk = 4
		WHERE uuid = ?
	`, bStartEnv.Data.UUID)
	s.Require().NoError(err)

	// Also test Lazy Expiration on User C: backdate expires_at by 30s (> 10s grace window), then PATCH answers -> 409 Conflict & auto-completed!
	cStart, err := s.Http(s.T()).WithToken(tokenC).Post("/api/v1/assessments/cat-mini-1/attempts", nil)
	s.Require().NoError(err)
	var cStartEnv struct {
		Data struct {
			UUID string `json:"uuid"`
		} `json:"data"`
	}
	s.Require().NoError(cStart.Bind(&cStartEnv))
	_, err = facades.Orm().Query().Exec(`
		UPDATE attempts SET started_at = NOW() - INTERVAL '20 minutes', expires_at = NOW() - INTERVAL '30 seconds' WHERE uuid = ?
	`, cStartEnv.Data.UUID)
	s.Require().NoError(err)

	expiredPatch, err := s.Http(s.T()).
		WithToken(tokenC).
		WithHeader("Content-Type", "application/json").
		Patch("/api/v1/attempts/"+cStartEnv.Data.UUID+"/answers", jsonReader(s.T(), []map[string]any{
			{"question_id": qs[0].ID, "selected_option": "E"},
		}))
	s.Require().NoError(err)
	expiredPatch.AssertConflict()

	// Verify Leaderboard order:
	// #1 Budi Santoso (PassedPG=true, Total=14, TKP=5)
	// #2 An***ma [masked Andi Pratama] (PassedPG=true, Total=14, TKP=4 — re-test score 15 ignored!)
	// #3 Citra Dewi (PassedPG=false, Total=0 from lazy expiration)
	lbResp, err := s.Http(s.T()).
		WithToken(tokenA).
		Get("/api/v1/assessments/cat-mini-1/leaderboard")
	s.Require().NoError(err)
	lbResp.AssertOk()

	var lbEnv struct {
		Data services.LeaderboardResponse `json:"data"`
	}
	s.Require().NoError(lbResp.Bind(&lbEnv))
	s.Require().Len(lbEnv.Data.Entries, 3)

	s.Equal(1, lbEnv.Data.Entries[0].Rank)
	s.Equal("Budi Santoso", lbEnv.Data.Entries[0].DisplayName)
	s.Equal(14, lbEnv.Data.Entries[0].ScoreTotal)
	s.Equal(5, lbEnv.Data.Entries[0].ScoreTKP)

	s.Equal(2, lbEnv.Data.Entries[1].Rank)
	s.Equal("An***ma", lbEnv.Data.Entries[1].DisplayName)
	s.Equal(14, lbEnv.Data.Entries[1].ScoreTotal)
	s.Equal(4, lbEnv.Data.Entries[1].ScoreTKP)

	s.Equal(3, lbEnv.Data.Entries[2].Rank)
	s.Equal("Citra Dewi", lbEnv.Data.Entries[2].DisplayName)
	s.False(lbEnv.Data.Entries[2].PassedPG)
}
