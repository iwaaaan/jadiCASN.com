package migrations

import (
	"goravel/app/facades"
)

type M20261211000006CreateAssessmentQuestionsTable struct{}

func (r *M20261211000006CreateAssessmentQuestionsTable) Signature() string {
	return "20261211000006_create_assessment_questions_table"
}

func (r *M20261211000006CreateAssessmentQuestionsTable) Up() error {
	return facades.Schema().Sql(`
		CREATE TABLE IF NOT EXISTS assessment_questions (
			assessment_id BIGINT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
			question_id BIGINT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
			seq_no SMALLINT NOT NULL,
			PRIMARY KEY (assessment_id, seq_no),
			CONSTRAINT uq_assessment_question UNIQUE (assessment_id, question_id)
		);
	`)
}

func (r *M20261211000006CreateAssessmentQuestionsTable) Down() error {
	return facades.Schema().DropIfExists("assessment_questions")
}
