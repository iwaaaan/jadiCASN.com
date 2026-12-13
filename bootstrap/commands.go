package bootstrap

import (
	"github.com/goravel/framework/contracts/console"

	"goravel/app/console/commands"
)

func Commands() []console.Command {
	return []console.Command{
		&commands.ImportQuestions{},
		&commands.ImportFormations{},
		&commands.SeedMaterials{},
		&commands.SeedUsers{},
		&commands.RenameTryoutBrands{},
	}
}
