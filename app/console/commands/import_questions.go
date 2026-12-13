package commands

import (
	"errors"
	"fmt"
	"strings"

	"github.com/goravel/framework/contracts/console"
	"github.com/goravel/framework/contracts/console/command"

	"goravel/app/services"
)

type ImportQuestions struct{}

func (r *ImportQuestions) Signature() string {
	return "import:questions"
}

func (r *ImportQuestions) Description() string {
	return "Impor bank soal SKD dari berkas JSON (TWK/TIU/TKP) beserta mirroring gambar lokal"
}

func (r *ImportQuestions) Extend() command.Extend {
	return command.Extend{
		Category:  "maucasn",
		ArgsUsage: "<file.json>",
		Flags: []command.Flag{
			&command.StringFlag{
				Name:  "tryout-slug",
				Usage: "Slug paket Tryout CAT untuk merakit soal hasil impor (opsional; otomatis untuk set 110 soal)",
			},
			&command.StringFlag{
				Name:  "tryout-title",
				Usage: "Judul paket Tryout CAT (opsional)",
			},
			&command.BoolFlag{
				Name:  "dry-run",
				Usage: "Validasi berkas JSON tanpa menulis ke database atau mengunduh gambar",
			},
			&command.BoolFlag{
				Name:  "skip-images",
				Usage: "Lewati pengunduhan gambar eksternal (simpan URL apa adanya)",
			},
		},
	}
}

func (r *ImportQuestions) Handle(ctx console.Context) error {
	filePath := strings.TrimSpace(ctx.Argument(0))
	if filePath == "" {
		return errors.New("argumen path berkas JSON wajib diisi, contoh: go run . artisan import:questions soal.json")
	}

	svc := services.NewQuestionImportService()
	opts := services.ImportOptions{
		TryoutSlug:  ctx.Option("tryout-slug"),
		TryoutTitle: ctx.Option("tryout-title"),
		DryRun:      ctx.OptionBool("dry-run"),
		SkipImages:  ctx.OptionBool("skip-images"),
	}

	ctx.Info(fmt.Sprintf("Memproses berkas: %s ...", filePath))
	report, err := svc.ImportFile(filePath, opts)
	if err != nil {
		ctx.Error(fmt.Sprintf("Impor gagal: %v", err))
		return err
	}

	if opts.DryRun {
		ctx.Info(fmt.Sprintf("[DRY-RUN SUKSES] %d soal valid (SHA256: %s)", report.TotalRows, report.FileSHA256[:16]))
		return nil
	}
	if report.SkippedExisting {
		ctx.Info(fmt.Sprintf("[IDEMPOTEN] Berkas %s sudah pernah diimpor (%d soal). Tidak ada duplikasi dibuat.", report.SourceFilename, report.ImportedRows))
	} else {
		ctx.Info(fmt.Sprintf("[SUKSES] Berhasil mengimpor %d/%d soal | Gambar tersalin: %d | Gagal unduh gambar: %d",
			report.ImportedRows, report.TotalRows, report.ImageMirrored, report.ImageFailures))
	}
	if report.TryoutSlug != "" {
		ctx.Info(fmt.Sprintf("Paket Tryout CAT aktif: %s", report.TryoutSlug))
	}
	for _, w := range report.Warnings {
		ctx.Warning(w)
	}
	return nil
}
