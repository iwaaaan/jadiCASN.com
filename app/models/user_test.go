package models

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
)

func TestUserOnboardingStep(t *testing.T) {
	now := time.Now()

	admin := &User{Role: "admin"}
	assert.Equal(t, "completed", admin.OnboardingStep())

	completed := &User{
		Role:                  "user",
		Name:                  "Budi",
		PhoneWA:               "08123456789",
		DomicileProvince:      "Jawa Barat",
		DomicileCity:          "Bandung",
		EducationLevel:        "D-IV/S-1",
		AlmaMater:             "UNPAD",
		StudyProgram:          "Ilmu Hukum",
		GraduationYear:        2024,
		TargetInstansi:        "Kemenkeu",
		TargetJabatan:         "Analis Anggaran",
		OnboardingCompletedAt: &now,
	}
	assert.Equal(t, "completed", completed.OnboardingStep())

	incompleteProfile := &User{Role: "user", Name: "Budi"}
	assert.Equal(t, "profile", incompleteProfile.OnboardingStep())

	readyForTarget := &User{
		Role:             "user",
		Name:             "Budi",
		PhoneWA:          "08123456789",
		DomicileProvince: "Jawa Barat",
		DomicileCity:     "Bandung",
		EducationLevel:   "D-IV/S-1",
		AlmaMater:        "UNPAD",
		StudyProgram:     "Ilmu Hukum",
		GraduationYear:   2024,
	}
	assert.Equal(t, "target_formation", readyForTarget.OnboardingStep())
}
