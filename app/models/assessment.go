package models

import "time"

const (
	AssessmentModeDailyQuiz = "daily_quiz"
	AssessmentModeCatTryout = "cat_tryout"
)

type Assessment struct {
	ID              uint      `gorm:"primaryKey" json:"id"`
	Slug            string    `gorm:"column:slug;uniqueIndex" json:"slug"`
	Title           string    `gorm:"column:title" json:"title"`
	Mode            string    `gorm:"column:mode" json:"mode"`
	QuizDate        *string   `gorm:"column:quiz_date" json:"quiz_date,omitempty"`
	DurationSeconds int       `gorm:"column:duration_seconds" json:"duration_seconds"`
	QuestionCount   int       `gorm:"column:question_count" json:"question_count"`
	PgTWK           int       `gorm:"column:pg_twk" json:"pg_twk"`
	PgTIU           int       `gorm:"column:pg_tiu" json:"pg_tiu"`
	PgTKP           int       `gorm:"column:pg_tkp" json:"pg_tkp"`
	IsPublished     bool      `gorm:"column:is_published" json:"is_published"`
	CreatedAt       time.Time `gorm:"column:created_at" json:"created_at"`
	UpdatedAt       time.Time `gorm:"column:updated_at" json:"updated_at"`
}

func (a *Assessment) TableName() string {
	return "assessments"
}

type AssessmentQuestion struct {
	AssessmentID uint `gorm:"column:assessment_id;primaryKey" json:"assessment_id"`
	QuestionID   uint `gorm:"column:question_id" json:"question_id"`
	SeqNo        int  `gorm:"column:seq_no;primaryKey" json:"seq_no"`
}

func (aq *AssessmentQuestion) TableName() string {
	return "assessment_questions"
}
