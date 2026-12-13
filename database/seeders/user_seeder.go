package seeders

import (
	"time"

	"goravel/app/facades"
	"goravel/app/models"
	"goravel/app/services"
)

type UserSeeder struct{}

func (s *UserSeeder) Signature() string {
	return "UserSeeder"
}

func (s *UserSeeder) Run() error {
	now := time.Now()
	defaultPasswordHash, err := facades.Hash().Make("password123")
	if err != nil {
		return err
	}

	type seedAccount struct {
		Name         string
		Email        string
		Role         string
		IsNameMasked bool
		SampleScore  *struct {
			TWK      int
			TIU      int
			TKP      int
			PassedPG bool
			Duration int
		}
	}

	accounts := []seedAccount{
		{
			Name:         "Administrator mauCASN",
			Email:        "admin@maucasn.com",
			Role:         "admin",
			IsNameMasked: false,
		},
		{
			Name:         "Budi Pratama",
			Email:        "peserta@maucasn.com",
			Role:         "user",
			IsNameMasked: false,
		},
		{
			Name:         "Siti Rahmawati",
			Email:        "siti@maucasn.com",
			Role:         "user",
			IsNameMasked: false,
			SampleScore: &struct {
				TWK      int
				TIU      int
				TKP      int
				PassedPG bool
				Duration int
			}{TWK: 105, TIU: 135, TKP: 198, PassedPG: true, Duration: 4920},
		},
		{
			Name:         "Andi Saputra",
			Email:        "andi@maucasn.com",
			Role:         "user",
			IsNameMasked: true,
			SampleScore: &struct {
				TWK      int
				TIU      int
				TKP      int
				PassedPG bool
				Duration int
			}{TWK: 95, TIU: 130, TKP: 190, PassedPG: true, Duration: 5180},
		},
		{
			Name:         "Citra Lestari",
			Email:        "citra@maucasn.com",
			Role:         "user",
			IsNameMasked: false,
			SampleScore: &struct {
				TWK      int
				TIU      int
				TKP      int
				PassedPG bool
				Duration int
			}{TWK: 85, TIU: 120, TKP: 187, PassedPG: true, Duration: 5410},
		},
		{
			Name:         "Dimas Nugroho",
			Email:        "dimas@maucasn.com",
			Role:         "user",
			IsNameMasked: false,
			SampleScore: &struct {
				TWK      int
				TIU      int
				TKP      int
				PassedPG bool
				Duration int
			}{TWK: 60, TIU: 110, TKP: 175, PassedPG: false, Duration: 5650},
		},
	}

	var mainTryout models.Assessment
	_ = facades.Orm().Query().Where("mode = ? AND is_published = ?", models.AssessmentModeCatTryout, true).Order("id asc").First(&mainTryout)

	for _, acc := range accounts {
		var user models.User
		if err := facades.Orm().Query().Where("email = ?", acc.Email).First(&user); err != nil || user.ID == 0 {
			uid, uidErr := services.NewUUIDv4()
			if uidErr != nil {
				return uidErr
			}
			user = models.User{
				UUID:         uid,
				Name:         acc.Name,
				Email:        acc.Email,
				PasswordHash: defaultPasswordHash,
				Role:         acc.Role,
				IsNameMasked: acc.IsNameMasked,
				CreatedAt:    now,
				UpdatedAt:    now,
			}
			if err := facades.Orm().Query().Create(&user); err != nil {
				return err
			}
		}

		// Seed sample official leaderboard attempts on the first CAT tryout for peer accounts
		if acc.SampleScore != nil && mainTryout.ID > 0 {
			hasAttempt, err := facades.Orm().Query().
				Model(&models.Attempt{}).
				Where("user_id = ? AND assessment_id = ?", user.ID, mainTryout.ID).
				Exists()
			if err != nil {
				return err
			}
			if !hasAttempt {
				attUID, uidErr := services.NewUUIDv4()
				if uidErr != nil {
					return uidErr
				}
				dur := acc.SampleScore.Duration
				started := now.Add(-time.Duration(dur+600) * time.Second)
				completed := started.Add(time.Duration(dur) * time.Second)
				expires := started.Add(time.Duration(mainTryout.DurationSeconds) * time.Second)
				total := acc.SampleScore.TWK + acc.SampleScore.TIU + acc.SampleScore.TKP

				att := models.Attempt{
					UUID:               attUID,
					UserID:             user.ID,
					AssessmentID:       mainTryout.ID,
					Status:             models.AttemptStatusCompleted,
					IsOfficialRanking:  true,
					StartedAt:          started,
					ExpiresAt:          expires,
					CompletedAt:        &completed,
					DurationUsedSecond: &dur,
					ScoreTWK:           acc.SampleScore.TWK,
					ScoreTIU:           acc.SampleScore.TIU,
					ScoreTKP:           acc.SampleScore.TKP,
					ScoreTotal:         total,
					PassedPG:           acc.SampleScore.PassedPG,
					CreatedAt:          started,
					UpdatedAt:          completed,
				}
				if err := facades.Orm().Query().Create(&att); err != nil {
					return err
				}
			}
		}
	}

	return nil
}
