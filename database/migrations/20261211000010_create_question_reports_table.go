package migrations

import (
	"goravel/app/facades"
)

type M20261211000010CreateQuestionReportsTable struct{}

func (r *M20261211000010CreateQuestionReportsTable) Signature() string {
	return "20261211000010_create_question_reports_table"
}

func (r *M20261211000010CreateQuestionReportsTable) Up() error {
	return facades.Schema().Sql(`
		CREATE TABLE IF NOT EXISTS question_reports (
			id BIGSERIAL PRIMARY KEY,
			question_id BIGINT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
			attempt_id BIGINT NULL REFERENCES attempts(id) ON DELETE SET NULL,
			user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
			reason VARCHAR(40) NOT NULL,
			notes TEXT NOT NULL DEFAULT '',
			status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'resolved')),
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		);
		CREATE INDEX IF NOT EXISTS idx_question_reports_status ON question_reports (status, created_at DESC);
		CREATE INDEX IF NOT EXISTS idx_question_reports_question_id ON question_reports (question_id);
	`)
}

func (r *M20261211000010CreateQuestionReportsTable) Down() error {
	return facades.Schema().DropIfExists("question_reports")
}
