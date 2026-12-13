package services

import (
	"errors"
	"time"

	"goravel/app/facades"
	"goravel/app/models"
)

var ErrMaterialNotFound = errors.New("materi tidak ditemukan")

type MaterialService struct{}

func NewMaterialService() *MaterialService {
	return &MaterialService{}
}

type MaterialItemDTO struct {
	ID          uint       `json:"id"`
	Slug        string     `json:"slug"`
	Subtest     string     `json:"subtest"`
	ModuleTitle string     `json:"module_title"`
	TopicTitle  string     `json:"topic_title"`
	SortOrder   int        `json:"sort_order"`
	ReadMinutes int        `json:"read_minutes"`
	IsCompleted bool       `json:"is_completed"`
	CompletedAt *time.Time `json:"completed_at,omitempty"`
}

type MaterialListResponse struct {
	TotalTopics     int               `json:"total_topics"`
	CompletedTopics int               `json:"completed_topics"`
	ProgressPercent int               `json:"progress_percent"`
	Items           []MaterialItemDTO `json:"items"`
}

type MaterialNavRef struct {
	Slug       string `json:"slug"`
	TopicTitle string `json:"topic_title"`
}

type MaterialDetailDTO struct {
	MaterialItemDTO
	ContentMarkdown string          `json:"content_markdown"`
	PrevTopic       *MaterialNavRef `json:"prev_topic,omitempty"`
	NextTopic       *MaterialNavRef `json:"next_topic,omitempty"`
}

func (s *MaterialService) ListWithProgress(userID uint) (*MaterialListResponse, error) {
	var materials []models.Material
	if err := facades.Orm().Query().
		Select("id", "slug", "subtest", "module_title", "topic_title", "sort_order", "read_minutes", "created_at", "updated_at").
		Order("sort_order asc, id asc").
		Find(&materials); err != nil {
		return nil, err
	}

	var progressRows []models.UserMaterialProgress
	if err := facades.Orm().Query().Where("user_id = ?", userID).Find(&progressRows); err != nil {
		return nil, err
	}
	completedMap := make(map[uint]time.Time, len(progressRows))
	for _, p := range progressRows {
		completedMap[p.MaterialID] = p.CompletedAt
	}

	items := make([]MaterialItemDTO, 0, len(materials))
	completedCount := 0
	for _, m := range materials {
		dto := MaterialItemDTO{
			ID:          m.ID,
			Slug:        m.Slug,
			Subtest:     m.Subtest,
			ModuleTitle: m.ModuleTitle,
			TopicTitle:  m.TopicTitle,
			SortOrder:   m.SortOrder,
			ReadMinutes: m.ReadMinutes,
		}
		if ts, ok := completedMap[m.ID]; ok {
			t := ts
			dto.IsCompleted = true
			dto.CompletedAt = &t
			completedCount++
		}
		items = append(items, dto)
	}

	pct := 0
	if len(materials) > 0 {
		pct = (completedCount * 100) / len(materials)
	}

	return &MaterialListResponse{
		TotalTopics:     len(materials),
		CompletedTopics: completedCount,
		ProgressPercent: pct,
		Items:           items,
	}, nil
}

func (s *MaterialService) GetBySlug(slug string, userID uint) (*MaterialDetailDTO, error) {
	var all []models.Material
	if err := facades.Orm().Query().Order("sort_order asc, id asc").Find(&all); err != nil {
		return nil, err
	}

	targetIdx := -1
	for i := range all {
		if all[i].Slug == slug {
			targetIdx = i
			break
		}
	}
	if targetIdx < 0 {
		return nil, ErrMaterialNotFound
	}
	m := all[targetIdx]

	var prog models.UserMaterialProgress
	isCompleted := false
	var completedAt *time.Time
	if err := facades.Orm().Query().Where("user_id = ? AND material_id = ?", userID, m.ID).First(&prog); err == nil && prog.MaterialID > 0 {
		isCompleted = true
		ts := prog.CompletedAt
		completedAt = &ts
	}

	detail := &MaterialDetailDTO{
		MaterialItemDTO: MaterialItemDTO{
			ID:          m.ID,
			Slug:        m.Slug,
			Subtest:     m.Subtest,
			ModuleTitle: m.ModuleTitle,
			TopicTitle:  m.TopicTitle,
			SortOrder:   m.SortOrder,
			ReadMinutes: m.ReadMinutes,
			IsCompleted: isCompleted,
			CompletedAt: completedAt,
		},
		ContentMarkdown: m.ContentMarkdown,
	}
	if targetIdx > 0 {
		detail.PrevTopic = &MaterialNavRef{
			Slug:       all[targetIdx-1].Slug,
			TopicTitle: all[targetIdx-1].TopicTitle,
		}
	}
	if targetIdx+1 < len(all) {
		detail.NextTopic = &MaterialNavRef{
			Slug:       all[targetIdx+1].Slug,
			TopicTitle: all[targetIdx+1].TopicTitle,
		}
	}
	return detail, nil
}

func (s *MaterialService) ToggleComplete(slug string, userID uint) (bool, error) {
	var m models.Material
	if err := facades.Orm().Query().Where("slug = ?", slug).First(&m); err != nil || m.ID == 0 {
		return false, ErrMaterialNotFound
	}

	exists, err := facades.Orm().Query().
		Model(&models.UserMaterialProgress{}).
		Where("user_id = ? AND material_id = ?", userID, m.ID).
		Exists()
	if err != nil {
		return false, err
	}

	if exists {
		if _, err := facades.Orm().Query().
			Where("user_id = ? AND material_id = ?", userID, m.ID).
			Delete(&models.UserMaterialProgress{}); err != nil {
			return false, err
		}
		return false, nil
	}

	rec := models.UserMaterialProgress{
		UserID:      userID,
		MaterialID:  m.ID,
		CompletedAt: time.Now(),
	}
	if err := facades.Orm().Query().Create(&rec); err != nil {
		return false, err
	}
	return true, nil
}
