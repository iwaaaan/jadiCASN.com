package models

import "time"

type ImportBatch struct {
	ID             uint      `gorm:"primaryKey" json:"id"`
	SourceFilename string    `gorm:"column:source_filename" json:"source_filename"`
	FileSHA256     string    `gorm:"column:file_sha256;uniqueIndex" json:"file_sha256"`
	TotalRows      int       `gorm:"column:total_rows" json:"total_rows"`
	ImportedRows   int       `gorm:"column:imported_rows" json:"imported_rows"`
	ImageFailures  int       `gorm:"column:image_failures" json:"image_failures"`
	CreatedAt      time.Time `gorm:"column:created_at" json:"created_at"`
}

func (b *ImportBatch) TableName() string {
	return "import_batches"
}
