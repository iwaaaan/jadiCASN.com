package migrations

import (
	"goravel/app/facades"
)

type M20261213000017CreateSupportTicketsTable struct{}

func (r *M20261213000017CreateSupportTicketsTable) Signature() string {
	return "20261213000017_create_support_tickets_table"
}

func (r *M20261213000017CreateSupportTicketsTable) Up() error {
	if err := facades.Schema().Sql(`
		CREATE TABLE IF NOT EXISTS support_tickets (
			id BIGSERIAL PRIMARY KEY,
			user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
			type VARCHAR(20) NOT NULL DEFAULT 'ticket',
			category VARCHAR(60) NOT NULL DEFAULT 'Lainnya',
			subject VARCHAR(200) NOT NULL,
			message TEXT NOT NULL,
			status VARCHAR(20) NOT NULL DEFAULT 'open',
			created_at TIMESTAMP NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMP NOT NULL DEFAULT NOW()
		);
	`); err != nil {
		return err
	}

	return facades.Schema().Sql(`
		CREATE INDEX IF NOT EXISTS idx_support_tickets_user_type_created
		ON support_tickets(user_id, type, created_at DESC);
	`)
}

func (r *M20261213000017CreateSupportTicketsTable) Down() error {
	return facades.Schema().Sql(`DROP TABLE IF EXISTS support_tickets;`)
}
