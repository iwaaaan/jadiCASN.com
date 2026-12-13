package migrations

import (
	"goravel/app/facades"
)

type M20261212000016AddCategoryAndDrillingTables struct{}

func (r *M20261212000016AddCategoryAndDrillingTables) Signature() string {
	return "20261212000016_add_category_and_drilling_tables"
}

func (r *M20261212000016AddCategoryAndDrillingTables) Up() error {
	if err := facades.Schema().Sql(`
		ALTER TABLE questions
		ADD COLUMN IF NOT EXISTS category VARCHAR(100) NOT NULL DEFAULT '';
	`); err != nil {
		return err
	}

	if err := facades.Schema().Sql(`
		CREATE INDEX IF NOT EXISTS idx_questions_subtest_category
		ON questions(subtest, category);
	`); err != nil {
		return err
	}

	if err := facades.Schema().Sql(`
		CREATE TABLE IF NOT EXISTS drilling_sessions (
			id BIGSERIAL PRIMARY KEY,
			uuid VARCHAR(36) NOT NULL UNIQUE,
			user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
			subtest VARCHAR(10) NOT NULL,
			category VARCHAR(100) NOT NULL DEFAULT '',
			source_mode VARCHAR(30) NOT NULL DEFAULT 'random',
			question_count INT NOT NULL,
			duration_seconds INT NOT NULL,
			status VARCHAR(20) NOT NULL DEFAULT 'in_progress',
			started_at TIMESTAMP NOT NULL DEFAULT NOW(),
			expires_at TIMESTAMP NOT NULL,
			submitted_at TIMESTAMP NULL,
			correct_count INT NOT NULL DEFAULT 0,
			total_score INT NOT NULL DEFAULT 0,
			max_score INT NOT NULL DEFAULT 0,
			created_at TIMESTAMP NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMP NOT NULL DEFAULT NOW()
		);
	`); err != nil {
		return err
	}

	if err := facades.Schema().Sql(`
		CREATE INDEX IF NOT EXISTS idx_drilling_sessions_user_created
		ON drilling_sessions(user_id, created_at DESC);
	`); err != nil {
		return err
	}

	return facades.Schema().Sql(`
		CREATE TABLE IF NOT EXISTS drilling_items (
			id BIGSERIAL PRIMARY KEY,
			drilling_session_id BIGINT NOT NULL REFERENCES drilling_sessions(id) ON DELETE CASCADE,
			question_id BIGINT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
			sort_order INT NOT NULL,
			selected_option VARCHAR(5) NULL,
			is_marked_doubt BOOLEAN NOT NULL DEFAULT FALSE,
			is_correct BOOLEAN NOT NULL DEFAULT FALSE,
			score_earned INT NOT NULL DEFAULT 0,
			answered_at TIMESTAMP NULL,
			CONSTRAINT uq_drilling_items_order UNIQUE (drilling_session_id, sort_order),
			CONSTRAINT uq_drilling_items_question UNIQUE (drilling_session_id, question_id)
		);
	`)
}

func (r *M20261212000016AddCategoryAndDrillingTables) Down() error {
	if err := facades.Schema().Sql(`DROP TABLE IF EXISTS drilling_items;`); err != nil {
		return err
	}
	if err := facades.Schema().Sql(`DROP TABLE IF EXISTS drilling_sessions;`); err != nil {
		return err
	}
	if err := facades.Schema().Sql(`DROP INDEX IF EXISTS idx_questions_subtest_category;`); err != nil {
		return err
	}
	return facades.Schema().Sql(`ALTER TABLE questions DROP COLUMN IF EXISTS category;`)
}
