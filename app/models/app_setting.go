package models

import "time"

type AppSetting struct {
	Key       string     `gorm:"primaryKey;column:key" json:"key"`
	Value     string     `gorm:"column:value" json:"value"`
	UpdatedAt *time.Time `gorm:"column:updated_at" json:"updated_at"`
}

func (s *AppSetting) TableName() string {
	return "app_settings"
}
