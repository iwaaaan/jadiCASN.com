package models

import "time"

type Material struct {
	ID              uint      `gorm:"primaryKey" json:"id"`
	Slug            string    `gorm:"column:slug;uniqueIndex" json:"slug"`
	Subtest         string    `gorm:"column:subtest" json:"subtest"`
	ModuleTitle     string    `gorm:"column:module_title" json:"module_title"`
	TopicTitle      string    `gorm:"column:topic_title" json:"topic_title"`
	SortOrder       int       `gorm:"column:sort_order" json:"sort_order"`
	ReadMinutes     int       `gorm:"column:read_minutes" json:"read_minutes"`
	ContentMarkdown string    `gorm:"column:content_markdown" json:"content_markdown,omitempty"`
	CreatedAt       time.Time `gorm:"column:created_at" json:"created_at"`
	UpdatedAt       time.Time `gorm:"column:updated_at" json:"updated_at"`
}

func (m *Material) TableName() string {
	return "materials"
}

type UserMaterialProgress struct {
	UserID      uint      `gorm:"column:user_id;primaryKey" json:"user_id"`
	MaterialID  uint      `gorm:"column:material_id;primaryKey" json:"material_id"`
	CompletedAt time.Time `gorm:"column:completed_at" json:"completed_at"`
}

func (p *UserMaterialProgress) TableName() string {
	return "user_material_progress"
}
