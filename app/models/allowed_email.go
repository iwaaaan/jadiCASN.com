package models

import "time"

type AllowedEmail struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	Email     string    `gorm:"column:email;uniqueIndex" json:"email"`
	Note      string    `gorm:"column:note" json:"note"`
	CreatedBy *uint     `gorm:"column:created_by" json:"created_by"`
	CreatedAt time.Time `gorm:"column:created_at" json:"created_at"`
}

func (a *AllowedEmail) TableName() string {
	return "allowed_emails"
}
