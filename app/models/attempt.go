package models

import "time"

const (
	AttemptStatusInProgress = "in_progress"
	AttemptStatusCompleted  = "completed"

	AttemptGraceWindow = 10 * time.Second
)

type Attempt struct {
	ID                 uint       `gorm:"primaryKey" json:"id"`
	UUID               string     `gorm:"column:uuid;uniqueIndex" json:"uuid"`
	UserID             uint       `gorm:"column:user_id" json:"user_id"`
	AssessmentID       uint       `gorm:"column:assessment_id" json:"assessment_id"`
	Status             string     `gorm:"column:status" json:"status"`
	IsOfficialRanking  bool       `gorm:"column:is_official_ranking" json:"is_official_ranking"`
	StartedAt          time.Time  `gorm:"column:started_at" json:"started_at"`
	ExpiresAt          time.Time  `gorm:"column:expires_at" json:"expires_at"`
	CompletedAt        *time.Time `gorm:"column:completed_at" json:"completed_at,omitempty"`
	DurationUsedSecond *int       `gorm:"column:duration_used_seconds" json:"duration_used_seconds,omitempty"`
	ScoreTWK           int        `gorm:"column:score_twk" json:"score_twk"`
	ScoreTIU           int        `gorm:"column:score_tiu" json:"score_tiu"`
	ScoreTKP           int        `gorm:"column:score_tkp" json:"score_tkp"`
	ScoreTotal         int        `gorm:"column:score_total" json:"score_total"`
	PassedPG           bool       `gorm:"column:passed_pg" json:"passed_pg"`
	CreatedAt          time.Time  `gorm:"column:created_at" json:"created_at"`
	UpdatedAt          time.Time  `gorm:"column:updated_at" json:"updated_at"`
	Assessment         Assessment `gorm:"foreignKey:AssessmentID" json:"assessment,omitempty"`
}

func (a *Attempt) TableName() string {
	return "attempts"
}

func (a *Attempt) IsExpired(now time.Time) bool {
	return now.After(a.ExpiresAt)
}

func (a *Attempt) WithinGraceWindow(now time.Time, grace time.Duration) bool {
	return !now.After(a.ExpiresAt.Add(grace))
}

type AttemptAnswer struct {
	AttemptID      uint      `gorm:"column:attempt_id;primaryKey" json:"attempt_id"`
	QuestionID     uint      `gorm:"column:question_id;primaryKey" json:"question_id"`
	SelectedOption *string   `gorm:"column:selected_option" json:"selected_option"`
	IsDoubtful     bool      `gorm:"column:is_doubtful" json:"is_doubtful"`
	ScoreAwarded   int       `gorm:"column:score_awarded" json:"score_awarded"`
	UpdatedAt      time.Time `gorm:"column:updated_at" json:"updated_at"`
}

func (aa *AttemptAnswer) TableName() string {
	return "attempt_answers"
}
