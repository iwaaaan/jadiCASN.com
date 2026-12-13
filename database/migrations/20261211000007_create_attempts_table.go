package migrations

import (
	"goravel/app/facades"
)

type M20261211000007CreateAttemptsTable struct{}

func (r *M20261211000007CreateAttemptsTable) Signature() string {
	return "20261211000007_create_attempts_table"
}

func (r *M20261211000007CreateAttemptsTable) Up() error {
	return facades.Schema().Sql(`
		CREATE TABLE IF NOT EXISTS attempts (
			id BIGSERIAL PRIMARY KEY,
			uuid UUID NOT NULL UNIQUE,
			user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
			assessment_id BIGINT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
			status VARCHAR(20) NOT NULL CHECK (status IN ('in_progress', 'completed')),
			is_official_ranking BOOLEAN NOT NULL DEFAULT FALSE,
			started_at TIMESTAMPTZ NOT NULL,
			expires_at TIMESTAMPTZ NOT NULL,
			completed_at TIMESTAMPTZ NULL,
			duration_used_seconds INT NULL,
			score_twk SMALLINT NOT NULL DEFAULT 0,
			score_tiu SMALLINT NOT NULL DEFAULT 0,
			score_tkp SMALLINT NOT NULL DEFAULT 0,
			score_total SMALLINT NOT NULL DEFAULT 0,
			passed_pg BOOLEAN NOT NULL DEFAULT FALSE,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		);
		CREATE UNIQUE INDEX IF NOT EXISTS uq_attempts_first_official
			ON attempts (user_id, assessment_id)
			WHERE is_official_ranking = TRUE;
		CREATE UNIQUE INDEX IF NOT EXISTS uq_attempts_active_session
			ON attempts (user_id, assessment_id)
			WHERE status = 'in_progress';
		CREATE INDEX IF NOT EXISTS idx_attempts_bkn_leaderboard
			ON attempts (
				assessment_id,
				passed_pg DESC,
				score_total DESC,
				score_tkp DESC,
				score_tiu DESC,
				score_twk DESC,
				duration_used_seconds ASC,
				completed_at ASC
			)
			WHERE is_official_ranking = TRUE AND status = 'completed';
		CREATE INDEX IF NOT EXISTS idx_attempts_user_history
			ON attempts (user_id, completed_at DESC);
	`)
}

func (r *M20261211000007CreateAttemptsTable) Down() error {
	return facades.Schema().DropIfExists("attempts")
}
