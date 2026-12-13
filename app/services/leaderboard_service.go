package services

import (
	"errors"
	"time"

	"goravel/app/facades"
	"goravel/app/models"
)

var ErrAssessmentNotFound = errors.New("paket ujian tidak ditemukan")

type LeaderboardService struct{}

func NewLeaderboardService() *LeaderboardService {
	return &LeaderboardService{}
}

type LeaderboardEntryDTO struct {
	Rank                int        `json:"rank"`
	DisplayName         string     `json:"display_name"`
	IsCurrentUser       bool       `json:"is_current_user"`
	ScoreTotal          int        `json:"score_total"`
	ScoreTWK            int        `json:"score_twk"`
	ScoreTIU            int        `json:"score_tiu"`
	ScoreTKP            int        `json:"score_tkp"`
	PassedPG            bool       `json:"passed_pg"`
	DurationUsedSeconds int        `json:"duration_used_seconds"`
	CompletedAt         *time.Time `json:"completed_at,omitempty"`
}

type LeaderboardResponse struct {
	AssessmentSlug    string                `json:"assessment_slug"`
	AssessmentTitle   string                `json:"assessment_title"`
	AssessmentMode    string                `json:"assessment_mode"`
	TotalParticipants int64                 `json:"total_participants"`
	Page              int                   `json:"page"`
	PerPage           int                   `json:"per_page"`
	MyRank            *LeaderboardEntryDTO  `json:"my_rank"`
	Entries           []LeaderboardEntryDTO `json:"entries"`
}

type rawLeaderboardRow struct {
	Rank                int        `gorm:"column:rank"`
	UserID              uint       `gorm:"column:user_id"`
	UserName            string     `gorm:"column:user_name"`
	IsNameMasked        bool       `gorm:"column:is_name_masked"`
	ScoreTotal          int        `gorm:"column:score_total"`
	ScoreTWK            int        `gorm:"column:score_twk"`
	ScoreTIU            int        `gorm:"column:score_tiu"`
	ScoreTKP            int        `gorm:"column:score_tkp"`
	PassedPG            bool       `gorm:"column:passed_pg"`
	DurationUsedSeconds int        `gorm:"column:duration_used_seconds"`
	CompletedAt         *time.Time `gorm:"column:completed_at"`
}

func (s *LeaderboardService) GetGlobalLeaderboard(slug string, currentUserID uint, page, perPage int) (*LeaderboardResponse, error) {
	if page < 1 {
		page = 1
	}
	if perPage < 1 || perPage > 100 {
		perPage = 50
	}

	var assessment models.Assessment
	if err := facades.Orm().Query().Where("slug = ?", slug).First(&assessment); err != nil || assessment.ID == 0 {
		return nil, ErrAssessmentNotFound
	}

	total, err := facades.Orm().Query().
		Model(&models.Attempt{}).
		Where("assessment_id = ? AND is_official_ranking = ? AND status = ?", assessment.ID, true, models.AttemptStatusCompleted).
		Count()
	if err != nil {
		return nil, err
	}

	offset := (page - 1) * perPage
	var rows []rawLeaderboardRow
	querySQL := `
		SELECT
			ROW_NUMBER() OVER (
				ORDER BY
					a.passed_pg DESC,
					a.score_total DESC,
					a.score_tkp DESC,
					a.score_tiu DESC,
					a.score_twk DESC,
					COALESCE(a.duration_used_seconds, 999999) ASC,
					a.completed_at ASC,
					a.id ASC
			) AS rank,
			a.user_id,
			u.name AS user_name,
			u.is_name_masked,
			a.score_total,
			a.score_twk,
			a.score_tiu,
			a.score_tkp,
			a.passed_pg,
			COALESCE(a.duration_used_seconds, 0) AS duration_used_seconds,
			a.completed_at
		FROM attempts a
		JOIN users u ON u.id = a.user_id
		WHERE a.assessment_id = ?
		  AND a.is_official_ranking = TRUE
		  AND a.status = 'completed'
		ORDER BY rank ASC
		LIMIT ? OFFSET ?
	`
	if err := facades.Orm().Query().Raw(querySQL, assessment.ID, perPage, offset).Scan(&rows); err != nil {
		return nil, err
	}

	entries := make([]LeaderboardEntryDTO, 0, len(rows))
	var myRank *LeaderboardEntryDTO
	for _, r := range rows {
		isMe := r.UserID == currentUserID
		displayName := models.MaskDisplayName(r.UserName, r.IsNameMasked)
		if isMe {
			// Still show masked indicator if user enabled masking, or show their masked preview consistently
			displayName = models.MaskDisplayName(r.UserName, r.IsNameMasked)
		}
		dto := LeaderboardEntryDTO{
			Rank:                r.Rank,
			DisplayName:         displayName,
			IsCurrentUser:       isMe,
			ScoreTotal:          r.ScoreTotal,
			ScoreTWK:            r.ScoreTWK,
			ScoreTIU:            r.ScoreTIU,
			ScoreTKP:            r.ScoreTKP,
			PassedPG:            r.PassedPG,
			DurationUsedSeconds: r.DurationUsedSeconds,
			CompletedAt:         r.CompletedAt,
		}
		if isMe {
			copyMe := dto
			myRank = &copyMe
		}
		entries = append(entries, dto)
	}

	// If current user's official attempt is not on the current page, compute their exact BKN rank directly
	if myRank == nil && currentUserID > 0 {
		var myRow []rawLeaderboardRow
		myRankSQL := `
			WITH ranked AS (
				SELECT
					ROW_NUMBER() OVER (
						ORDER BY
							a.passed_pg DESC,
							a.score_total DESC,
							a.score_tkp DESC,
							a.score_tiu DESC,
							a.score_twk DESC,
							COALESCE(a.duration_used_seconds, 999999) ASC,
							a.completed_at ASC,
							a.id ASC
					) AS rank,
					a.user_id,
					u.name AS user_name,
					u.is_name_masked,
					a.score_total,
					a.score_twk,
					a.score_tiu,
					a.score_tkp,
					a.passed_pg,
					COALESCE(a.duration_used_seconds, 0) AS duration_used_seconds,
					a.completed_at
				FROM attempts a
				JOIN users u ON u.id = a.user_id
				WHERE a.assessment_id = ?
				  AND a.is_official_ranking = TRUE
				  AND a.status = 'completed'
			)
			SELECT * FROM ranked WHERE user_id = ? LIMIT 1
		`
		if err := facades.Orm().Query().Raw(myRankSQL, assessment.ID, currentUserID).Scan(&myRow); err == nil && len(myRow) > 0 {
			r := myRow[0]
			myRank = &LeaderboardEntryDTO{
				Rank:                r.Rank,
				DisplayName:         models.MaskDisplayName(r.UserName, r.IsNameMasked),
				IsCurrentUser:       true,
				ScoreTotal:          r.ScoreTotal,
				ScoreTWK:            r.ScoreTWK,
				ScoreTIU:            r.ScoreTIU,
				ScoreTKP:            r.ScoreTKP,
				PassedPG:            r.PassedPG,
				DurationUsedSeconds: r.DurationUsedSeconds,
				CompletedAt:         r.CompletedAt,
			}
		}
	}

	return &LeaderboardResponse{
		AssessmentSlug:    assessment.Slug,
		AssessmentTitle:   assessment.Title,
		AssessmentMode:    assessment.Mode,
		TotalParticipants: total,
		Page:              page,
		PerPage:           perPage,
		MyRank:            myRank,
		Entries:           entries,
	}, nil
}
