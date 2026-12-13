package migrations

import (
	"goravel/app/facades"
)

type M20261213000018AddOnboardingFieldsToUsersTable struct{}

func (r *M20261213000018AddOnboardingFieldsToUsersTable) Signature() string {
	return "20261213000018_add_onboarding_fields_to_users_table"
}

func (r *M20261213000018AddOnboardingFieldsToUsersTable) Up() error {
	return facades.Schema().Sql(`
		ALTER TABLE users
		ADD COLUMN IF NOT EXISTS phone_wa VARCHAR(30) NOT NULL DEFAULT '',
		ADD COLUMN IF NOT EXISTS domicile_province VARCHAR(100) NOT NULL DEFAULT '',
		ADD COLUMN IF NOT EXISTS domicile_city VARCHAR(100) NOT NULL DEFAULT '',
		ADD COLUMN IF NOT EXISTS education_level VARCHAR(20) NOT NULL DEFAULT '',
		ADD COLUMN IF NOT EXISTS alma_mater VARCHAR(150) NOT NULL DEFAULT '',
		ADD COLUMN IF NOT EXISTS study_program VARCHAR(150) NOT NULL DEFAULT '',
		ADD COLUMN IF NOT EXISTS graduation_year INTEGER NOT NULL DEFAULT 0,
		ADD COLUMN IF NOT EXISTS target_jabatan VARCHAR(150) NOT NULL DEFAULT '',
		ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMPTZ NULL;

		-- Only admins bypass onboarding by default; non-admin users with empty biodata must complete onboarding.
		UPDATE users
		SET onboarding_completed_at = COALESCE(created_at, NOW())
		WHERE role = 'admin' AND onboarding_completed_at IS NULL;
	`)
}

func (r *M20261213000018AddOnboardingFieldsToUsersTable) Down() error {
	return facades.Schema().Sql(`
		ALTER TABLE users
		DROP COLUMN IF EXISTS onboarding_completed_at,
		DROP COLUMN IF EXISTS target_jabatan,
		DROP COLUMN IF EXISTS graduation_year,
		DROP COLUMN IF EXISTS study_program,
		DROP COLUMN IF EXISTS alma_mater,
		DROP COLUMN IF EXISTS education_level,
		DROP COLUMN IF EXISTS domicile_city,
		DROP COLUMN IF EXISTS domicile_province,
		DROP COLUMN IF EXISTS phone_wa;
	`)
}
