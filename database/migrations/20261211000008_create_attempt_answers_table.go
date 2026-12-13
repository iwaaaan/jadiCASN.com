package migrations

import (
	"goravel/app/facades"
)

type M20261211000008CreateAttemptAnswersTable struct{}

func (r *M20261211000008CreateAttemptAnswersTable) Signature() string {
	return "20261211000008_create_attempt_answers_table"
}

func (r *M20261211000008CreateAttemptAnswersTable) Up() error {
	return facades.Schema().Sql(`
		CREATE TABLE IF NOT EXISTS attempt_answers (
			attempt_id BIGINT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
			question_id BIGINT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
			selected_option CHAR(1) NULL CHECK (selected_option IS NULL OR selected_option IN ('A', 'B', 'C', 'D', 'E')),
			is_doubtful BOOLEAN NOT NULL DEFAULT FALSE,
			score_awarded SMALLINT NOT NULL DEFAULT 0,
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			PRIMARY KEY (attempt_id, question_id)
		);
	`)
}

func (r *M20261211000008CreateAttemptAnswersTable) Down() error {
	return facades.Schema().DropIfExists("attempt_answers")
}
