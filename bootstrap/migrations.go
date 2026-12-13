package bootstrap

import (
	"github.com/goravel/framework/contracts/database/schema"

	"goravel/database/migrations"
)

func Migrations() []schema.Migration {
	return []schema.Migration{
		&migrations.M20210101000001CreateJobsTable{},
		&migrations.M20261211000001CreateUsersTable{},
		&migrations.M20261211000002CreateImportBatchesTable{},
		&migrations.M20261211000003CreateQuestionsTable{},
		&migrations.M20261211000004CreateQuestionOptionsTable{},
		&migrations.M20261211000005CreateAssessmentsTable{},
		&migrations.M20261211000006CreateAssessmentQuestionsTable{},
		&migrations.M20261211000007CreateAttemptsTable{},
		&migrations.M20261211000008CreateAttemptAnswersTable{},
		&migrations.M20261211000009CreateMaterialsTables{},
		&migrations.M20261211000010CreateQuestionReportsTable{},
		&migrations.M20261212000011AddAvatarUrlToUsersTable{},
		&migrations.M20261212000012AddTargetInstansiToUsersTable{},
		&migrations.M20261212000013AddActiveTokenHashToUsersTable{},
		&migrations.M20261212000014AddIsActiveToUsersTable{},
		&migrations.M20261212000015CreateAppSettingsAndAllowedEmailsTables{},
		&migrations.M20261212000016AddCategoryAndDrillingTables{},
		&migrations.M20261213000017CreateSupportTicketsTable{},
		&migrations.M20261213000018AddOnboardingFieldsToUsersTable{},
		&migrations.M20261213000019CreateFormationsTable{},
	}
}
