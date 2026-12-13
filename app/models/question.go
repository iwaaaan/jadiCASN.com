package models

import (
	"encoding/json"
	"strings"
	"time"
)

type Question struct {
	ID                uint             `gorm:"primaryKey" json:"id"`
	ImportBatchID     *uint            `gorm:"column:import_batch_id" json:"import_batch_id,omitempty"`
	SourceKey         *string          `gorm:"column:source_key;uniqueIndex" json:"source_key,omitempty"`
	Subtest           string           `gorm:"column:subtest" json:"subtest"`
	Category          string           `gorm:"column:category" json:"category"`
	QuestionText      string           `gorm:"column:question_text" json:"question_text"`
	QuestionImages    string           `gorm:"column:question_images;type:jsonb" json:"-"`
	ExplanationText   string           `gorm:"column:explanation_text" json:"-"`
	ExplanationImages string           `gorm:"column:explanation_images;type:jsonb" json:"-"`
	HasImageWarning   bool             `gorm:"column:has_image_warning" json:"has_image_warning"`
	CreatedAt         time.Time        `gorm:"column:created_at" json:"created_at"`
	UpdatedAt         time.Time        `gorm:"column:updated_at" json:"updated_at"`
	Options           []QuestionOption `gorm:"foreignKey:QuestionID" json:"options,omitempty"`
}

func (q *Question) TableName() string {
	return "questions"
}

type QuestionOption struct {
	ID           uint   `gorm:"primaryKey" json:"id"`
	QuestionID   uint   `gorm:"column:question_id" json:"question_id"`
	OptionKey    string `gorm:"column:option_key" json:"key"`
	OptionText   string `gorm:"column:option_text" json:"text"`
	OptionImages string `gorm:"column:option_images;type:jsonb" json:"-"`
	ScoreWeight  int    `gorm:"column:score_weight" json:"-"`
}

func (o *QuestionOption) TableName() string {
	return "question_options"
}

type ExamOptionDTO struct {
	Key    string   `json:"key"`
	Text   string   `json:"text"`
	Images []string `json:"images"`
}

type ExamQuestionDTO struct {
	ID             uint            `json:"id"`
	SeqNo          int             `json:"seq_no"`
	Subtest        string          `json:"subtest"`
	QuestionText   string          `json:"question_text"`
	QuestionImages []string        `json:"question_images"`
	Options        []ExamOptionDTO `json:"options"`
	SelectedOption *string         `json:"selected_option"`
	IsDoubtful     bool            `json:"is_doubtful"`
}

type ReviewOptionDTO struct {
	Key         string   `json:"key"`
	Text        string   `json:"text"`
	Images      []string `json:"images"`
	ScoreWeight int      `json:"score_weight"`
}

type ReviewQuestionDTO struct {
	ID                uint              `json:"id"`
	SeqNo             int               `json:"seq_no"`
	Subtest           string            `json:"subtest"`
	QuestionText      string            `json:"question_text"`
	QuestionImages    []string          `json:"question_images"`
	ExplanationText   string            `json:"explanation_text"`
	ExplanationImages []string          `json:"explanation_images"`
	Options           []ReviewOptionDTO `json:"options"`
	SelectedOption    *string           `json:"selected_option"`
	BestOption        string            `json:"best_option"`
	ScoreAwarded      int               `json:"score_awarded"`
	MaxScore          int               `json:"max_score"`
	IsDoubtful        bool              `json:"is_doubtful"`
}

func ParseImageList(raw string) []string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return []string{}
	}
	var paths []string
	if err := json.Unmarshal([]byte(trimmed), &paths); err != nil {
		return []string{}
	}
	out := make([]string, 0, len(paths))
	for _, p := range paths {
		p = strings.TrimSpace(p)
		if p == "" {
			continue
		}
		if !strings.HasPrefix(p, "http://") && !strings.HasPrefix(p, "https://") && !strings.HasPrefix(p, "/") {
			p = "/storage/" + p
		}
		out = append(out, p)
	}
	return out
}

// ToExamDTO strips score weights, answer keys, and explanations to prevent scraping during active attempts.
func (q *Question) ToExamDTO(seqNo int, selected *string, doubtful bool) ExamQuestionDTO {
	opts := make([]ExamOptionDTO, 0, len(q.Options))
	for _, o := range q.Options {
		opts = append(opts, ExamOptionDTO{
			Key:    strings.TrimSpace(o.OptionKey),
			Text:   o.OptionText,
			Images: ParseImageList(o.OptionImages),
		})
	}
	return ExamQuestionDTO{
		ID:             q.ID,
		SeqNo:          seqNo,
		Subtest:        q.Subtest,
		QuestionText:   q.QuestionText,
		QuestionImages: ParseImageList(q.QuestionImages),
		Options:        opts,
		SelectedOption: selected,
		IsDoubtful:     doubtful,
	}
}

// ToReviewDTO returns full weights, best option, and explanation for completed attempts only.
func (q *Question) ToReviewDTO(seqNo int, selected *string, doubtful bool, scoreAwarded int) ReviewQuestionDTO {
	opts := make([]ReviewOptionDTO, 0, len(q.Options))
	bestKey := ""
	maxWeight := -1
	for _, o := range q.Options {
		key := strings.TrimSpace(o.OptionKey)
		opts = append(opts, ReviewOptionDTO{
			Key:         key,
			Text:        o.OptionText,
			Images:      ParseImageList(o.OptionImages),
			ScoreWeight: o.ScoreWeight,
		})
		if o.ScoreWeight > maxWeight {
			maxWeight = o.ScoreWeight
			bestKey = key
		}
	}
	if maxWeight < 0 {
		maxWeight = 5
	}
	return ReviewQuestionDTO{
		ID:                q.ID,
		SeqNo:             seqNo,
		Subtest:           q.Subtest,
		QuestionText:      q.QuestionText,
		QuestionImages:    ParseImageList(q.QuestionImages),
		ExplanationText:   q.ExplanationText,
		ExplanationImages: ParseImageList(q.ExplanationImages),
		Options:           opts,
		SelectedOption:    selected,
		BestOption:        bestKey,
		ScoreAwarded:      scoreAwarded,
		MaxScore:          maxWeight,
		IsDoubtful:        doubtful,
	}
}
