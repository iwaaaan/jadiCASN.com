package commands

import (
	"errors"
	"fmt"
	"strings"

	"github.com/goravel/framework/contracts/console"
	"github.com/goravel/framework/contracts/console/command"

	"goravel/app/services"
)

type ImportFormations struct{}

func (r *ImportFormations) Signature() string {
	return "import:formations"
}

func (r *ImportFormations) Description() string {
	return "Impor data formasi CASN dari berkas JSON hasil collector SSCASN"
}

func (r *ImportFormations) Extend() command.Extend {
	return command.Extend{
		Category:  "maucasn",
		ArgsUsage: "<file.json>",
		Flags: []command.Flag{
			&command.BoolFlag{
				Name:  "dry-run",
				Usage: "Validasi berkas JSON tanpa menulis ke database",
			},
		},
	}
}

func (r *ImportFormations) Handle(ctx console.Context) error {
	filePath := strings.TrimSpace(ctx.Argument(0))
	if filePath == "" {
		return errors.New("argumen path berkas JSON wajib diisi, contoh: go run . artisan import:formations dataset/2026/formasi-all.json")
	}

	dryRun := ctx.OptionBool("dry-run")
	svc := services.NewFormationService()

	ctx.Info(fmt.Sprintf("Memproses berkas formasi: %s ...", filePath))
	report, err := svc.ImportFile(filePath, dryRun)
	if err != nil {
		ctx.Error(fmt.Sprintf("Impor formasi gagal: %v", err))
		return err
	}

	if dryRun {
		ctx.Info(fmt.Sprintf("[DRY-RUN SUKSES] %d formasi valid | Total kuota: %d | SHA256: %s",
			report.TotalRows, report.TotalQuota, report.FileSHA256[:16]))
		return nil
	}

	ctx.Info(fmt.Sprintf("[SUKSES] Tersimpan/diperbarui %d formasi | Total kuota: %d | SHA256: %s",
		report.Upserted, report.TotalQuota, report.FileSHA256[:16]))
	return nil
}
