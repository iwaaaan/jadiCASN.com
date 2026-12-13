package migrations

import (
	"goravel/app/facades"
)

type M20261211000003CreateQuestionsTable struct{}

func (r *M20261211000003CreateQuestionsTable) Signature() string {
	return "20261211000003_create_questions_table"
}

func (r *M20261211000003CreateQuestionsTable) Up() error {
	return facades.Schema().Sql(`
		CREATE TABLE IF NOT EXISTS questions (
			id BIGSERIAL PRIMARY KEY,
			import_batch_id BIGINT NULL REFERENCES import_batches(id) ON DELETE SET NULL,
			source_key VARCHAR(191) UNIQUE NULL,
			subtest VARCHAR(10) NOT NULL CHECK (subtest IN ('TWK', 'TIU', 'TKP')),
			question_text TEXT NOT NULL,
			question_images JSONB NOT NULL DEFAULT '[]'::jsonb,
			explanation_text TEXT NOT NULL,
			explanation_images JSONB NOT NULL DEFAULT '[]'::jsonb,
			has_image_warning BOOLEAN NOT NULL DEFAULT FALSE,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		);
		CREATE INDEX IF NOT EXISTS idx_questions_subtest ON questions (subtest);
	`)
}

func (r *M20261211000003CreateQuestionsTable) Down() error {
	return facades.Schema().DropIfExists("questions")
}
