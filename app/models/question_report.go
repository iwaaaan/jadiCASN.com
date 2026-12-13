package models

import "time"

const (
	ReportReasonBrokenImage = "gambar_rusak"
	ReportReasonTextTypo    = "teks_typo"
	ReportReasonWrongKey    = "kunci_keliru"
	ReportReasonUIBug       = "bug_tampilan"
	ReportReasonOther       = "lainnya"
)

type QuestionReport struct {
	ID         uint      `gorm:"primaryKey" json:"id"`
	QuestionID uint      `gorm:"column:question_id" json:"question_id"`
	AttemptID  *uint     `gorm:"column:attempt_id" json:"attempt_id,omitempty"`
	UserID     uint      `gorm:"column:user_id" json:"user_id"`
	Reason     string    `gorm:"column:reason" json:"reason"`
	Notes      string    `gorm:"column:notes" json:"notes"`
	Status     string    `gorm:"column:status" json:"status"`
	CreatedAt  time.Time `gorm:"column:created_at" json:"created_at"`
	UpdatedAt  time.Time `gorm:"column:updated_at" json:"updated_at"`
}

func (r *QuestionReport) TableName() string {
	return "question_reports"
}
