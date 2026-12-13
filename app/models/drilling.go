package models

import "time"

type DrillingSession struct {
	ID              uint           `gorm:"primaryKey" json:"id"`
	UUID            string         `gorm:"column:uuid;uniqueIndex" json:"uuid"`
	UserID          uint           `gorm:"column:user_id" json:"user_id"`
	Subtest         string         `gorm:"column:subtest" json:"subtest"`
	Category        string         `gorm:"column:category" json:"category"`
	SourceMode      string         `gorm:"column:source_mode" json:"source_mode"`
	QuestionCount   int            `gorm:"column:question_count" json:"question_count"`
	DurationSeconds int            `gorm:"column:duration_seconds" json:"duration_seconds"`
	Status          string         `gorm:"column:status" json:"status"`
	StartedAt       time.Time      `gorm:"column:started_at" json:"started_at"`
	ExpiresAt       time.Time      `gorm:"column:expires_at" json:"expires_at"`
	SubmittedAt     *time.Time     `gorm:"column:submitted_at" json:"submitted_at,omitempty"`
	CorrectCount    int            `gorm:"column:correct_count" json:"correct_count"`
	TotalScore      int            `gorm:"column:total_score" json:"total_score"`
	MaxScore        int            `gorm:"column:max_score" json:"max_score"`
	CreatedAt       time.Time      `gorm:"column:created_at" json:"created_at"`
	UpdatedAt       time.Time      `gorm:"column:updated_at" json:"updated_at"`
	Items           []DrillingItem `gorm:"foreignKey:DrillingSessionID" json:"items,omitempty"`
}

func (DrillingSession) TableName() string {
	return "drilling_sessions"
}

type DrillingItem struct {
	ID                uint       `gorm:"primaryKey" json:"id"`
	DrillingSessionID uint       `gorm:"column:drilling_session_id" json:"drilling_session_id"`
	QuestionID        uint       `gorm:"column:question_id" json:"question_id"`
	SortOrder         int        `gorm:"column:sort_order" json:"sort_order"`
	SelectedOption    *string    `gorm:"column:selected_option" json:"selected_option"`
	IsMarkedDoubt     bool       `gorm:"column:is_marked_doubt" json:"is_marked_doubt"`
	IsCorrect         bool       `gorm:"column:is_correct" json:"is_correct"`
	ScoreEarned       int        `gorm:"column:score_earned" json:"score_earned"`
	AnsweredAt        *time.Time `gorm:"column:answered_at" json:"answered_at,omitempty"`
	Question          Question   `gorm:"foreignKey:QuestionID" json:"question,omitempty"`
}

func (DrillingItem) TableName() string {
	return "drilling_items"
}
