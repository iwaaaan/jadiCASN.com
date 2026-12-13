package services

import (
	"errors"
	"fmt"
	"strings"
	"time"

	"goravel/app/facades"
	"goravel/app/models"
)

var ErrQuestionNotFound = errors.New("soal tidak ditemukan")

type QuestionReportService struct{}

func NewQuestionReportService() *QuestionReportService {
	return &QuestionReportService{}
}

type CreateReportInput struct {
	AttemptUUID string `json:"attempt_uuid"`
	Reason      string `json:"reason"`
	Notes       string `json:"notes"`
}

var allowedReportReasons = map[string]bool{
	models.ReportReasonBrokenImage: true,
	models.ReportReasonTextTypo:    true,
	models.ReportReasonWrongKey:    true,
	models.ReportReasonUIBug:       true,
	models.ReportReasonOther:       true,
}

func (s *QuestionReportService) CreateReport(userID, questionID uint, in CreateReportInput) (*models.QuestionReport, error) {
	if questionID == 0 {
		return nil, ErrQuestionNotFound
	}
	reason := strings.TrimSpace(strings.ToLower(in.Reason))
	if !allowedReportReasons[reason] {
		return nil, fmt.Errorf("%w: kategori laporan tidak valid", ErrValidationFailed)
	}
	notes := strings.TrimSpace(in.Notes)
	if len([]rune(notes)) > 1000 {
		return nil, fmt.Errorf("%w: keterangan maksimal 1000 karakter", ErrValidationFailed)
	}

	exists, err := facades.Orm().Query().Model(&models.Question{}).Where("id = ?", questionID).Exists()
	if err != nil {
		return nil, err
	}
	if !exists {
		return nil, ErrQuestionNotFound
	}

	var attemptID *uint
	if uid := strings.TrimSpace(in.AttemptUUID); uid != "" {
		var att models.Attempt
		if err := facades.Orm().Query().Where("uuid = ? AND user_id = ?", uid, userID).First(&att); err == nil && att.ID > 0 {
			id := att.ID
			attemptID = &id
		}
	}

	now := time.Now()
	report := models.QuestionReport{
		QuestionID: questionID,
		AttemptID:  attemptID,
		UserID:     userID,
		Reason:     reason,
		Notes:      notes,
		Status:     "open",
		CreatedAt:  now,
		UpdatedAt:  now,
	}
	if err := facades.Orm().Query().Create(&report); err != nil {
		return nil, err
	}
	return &report, nil
}
