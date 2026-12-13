package migrations

import (
	"goravel/app/facades"
)

type M20261211000005CreateAssessmentsTable struct{}

func (r *M20261211000005CreateAssessmentsTable) Signature() string {
	return "20261211000005_create_assessments_table"
}

func (r *M20261211000005CreateAssessmentsTable) Up() error {
	return facades.Schema().Sql(`
		CREATE TABLE IF NOT EXISTS assessments (
			id BIGSERIAL PRIMARY KEY,
			slug VARCHAR(191) NOT NULL UNIQUE,
			title VARCHAR(255) NOT NULL,
			mode VARCHAR(20) NOT NULL CHECK (mode IN ('daily_quiz', 'cat_tryout')),
			quiz_date DATE UNIQUE NULL,
			duration_seconds INT NOT NULL,
			question_count INT NOT NULL,
			pg_twk SMALLINT NOT NULL DEFAULT 65,
			pg_tiu SMALLINT NOT NULL DEFAULT 80,
			pg_tkp SMALLINT NOT NULL DEFAULT 166,
			is_published BOOLEAN NOT NULL DEFAULT TRUE,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		);
		CREATE INDEX IF NOT EXISTS idx_assessments_mode_published ON assessments (mode, is_published);
	`)
}

func (r *M20261211000005CreateAssessmentsTable) Down() error {
	return facades.Schema().DropIfExists("assessments")
}
