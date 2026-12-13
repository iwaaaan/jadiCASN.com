package migrations

import (
	"goravel/app/facades"
)

type M20261211000004CreateQuestionOptionsTable struct{}

func (r *M20261211000004CreateQuestionOptionsTable) Signature() string {
	return "20261211000004_create_question_options_table"
}

func (r *M20261211000004CreateQuestionOptionsTable) Up() error {
	return facades.Schema().Sql(`
		CREATE TABLE IF NOT EXISTS question_options (
			id BIGSERIAL PRIMARY KEY,
			question_id BIGINT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
			option_key CHAR(1) NOT NULL CHECK (option_key IN ('A', 'B', 'C', 'D', 'E')),
			option_text TEXT NOT NULL,
			option_images JSONB NOT NULL DEFAULT '[]'::jsonb,
			score_weight SMALLINT NOT NULL CHECK (score_weight >= 0 AND score_weight <= 5),
			CONSTRAINT uq_question_options_key UNIQUE (question_id, option_key)
		);
		CREATE INDEX IF NOT EXISTS idx_question_options_question_id ON question_options (question_id);
	`)
}

func (r *M20261211000004CreateQuestionOptionsTable) Down() error {
	return facades.Schema().DropIfExists("question_options")
}
