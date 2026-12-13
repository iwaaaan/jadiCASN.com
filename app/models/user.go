package models

import (
	"strings"
	"time"
)

type User struct {
	ID           uint      `gorm:"primaryKey" json:"id"`
	UUID         string    `gorm:"column:uuid;uniqueIndex" json:"uuid"`
	Name         string    `gorm:"column:name" json:"name"`
	Email        string    `gorm:"column:email;uniqueIndex" json:"email"`
	PasswordHash string    `gorm:"column:password_hash" json:"-"`
	Role                  string     `gorm:"column:role" json:"role"`
	PhoneWA               string     `gorm:"column:phone_wa" json:"phone_wa"`
	DomicileProvince      string     `gorm:"column:domicile_province" json:"domicile_province"`
	DomicileCity          string     `gorm:"column:domicile_city" json:"domicile_city"`
	EducationLevel        string     `gorm:"column:education_level" json:"education_level"`
	AlmaMater             string     `gorm:"column:alma_mater" json:"alma_mater"`
	StudyProgram          string     `gorm:"column:study_program" json:"study_program"`
	GraduationYear        int        `gorm:"column:graduation_year" json:"graduation_year"`
	TargetInstansi        string     `gorm:"column:target_instansi" json:"target_instansi"`
	TargetJabatan         string     `gorm:"column:target_jabatan" json:"target_jabatan"`
	OnboardingCompletedAt *time.Time `gorm:"column:onboarding_completed_at" json:"onboarding_completed_at"`
	AvatarURL             string     `gorm:"column:avatar_url" json:"avatar_url"`
	ActiveTokenHash       string     `gorm:"column:active_token_hash" json:"-"`
	IsActive              bool       `gorm:"column:is_active;default:true" json:"is_active"`
	IsNameMasked          bool       `gorm:"column:is_name_masked" json:"is_name_masked"`
	CreatedAt             time.Time  `gorm:"column:created_at" json:"created_at"`
	UpdatedAt             time.Time  `gorm:"column:updated_at" json:"updated_at"`
}

func (u *User) TableName() string {
	return "users"
}

// OnboardingStep returns "profile", "target_formation", or "completed".
func (u *User) OnboardingStep() string {
	if u.Role == "admin" {
		return "completed"
	}
	if strings.TrimSpace(u.PhoneWA) == "" ||
		strings.TrimSpace(u.DomicileProvince) == "" ||
		strings.TrimSpace(u.DomicileCity) == "" ||
		strings.TrimSpace(u.EducationLevel) == "" ||
		strings.TrimSpace(u.AlmaMater) == "" ||
		strings.TrimSpace(u.StudyProgram) == "" ||
		u.GraduationYear == 0 {
		return "profile"
	}
	if strings.TrimSpace(u.TargetInstansi) == "" ||
		strings.TrimSpace(u.TargetJabatan) == "" ||
		u.OnboardingCompletedAt == nil {
		return "target_formation"
	}
	return "completed"
}

// DisplayName returns a privacy-masked name when IsNameMasked is enabled.
func (u *User) DisplayName() string {
	return MaskDisplayName(u.Name, u.IsNameMasked)
}

func MaskDisplayName(name string, masked bool) string {
	trimmed := strings.TrimSpace(name)
	if !masked || trimmed == "" {
		return trimmed
	}
	runes := []rune(trimmed)
	if len(runes) <= 2 {
		return string(runes[0]) + "***"
	}
	if len(runes) <= 4 {
		return string(runes[:1]) + "***" + string(runes[len(runes)-1:])
	}
	return string(runes[:2]) + "***" + string(runes[len(runes)-2:])
}
