package services

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/goravel/framework/contracts/database/orm"

	"goravel/app/facades"
	"goravel/app/models"
)

const MaxMirroredImageBytes = 5 * 1024 * 1024 // 5 MB

type RawQuestionJSON struct {
	No               int                 `json:"no"`
	Category         string              `json:"category"`
	Question         string              `json:"question"`
	Options          map[string]string   `json:"options"`
	OptionImages     map[string][]string `json:"optionImages"`
	CorrectAnswer    string              `json:"correctAnswer"`
	Points           map[string]int      `json:"points"`
	Pembahasan       string              `json:"pembahasan"`
	Images           []json.RawMessage   `json:"images"`
	QuestionImages   []string            `json:"questionImages"`
	PembahasanImages []string            `json:"pembahasanImages"`
}

type NormalizedOption struct {
	Key         string
	Text        string
	Images      []string
	ScoreWeight int
}

type NormalizedQuestion struct {
	No                int
	SourceKey         string
	Subtest           string
	Category          string
	QuestionText      string
	QuestionImages    []string
	ExplanationText   string
	ExplanationImages []string
	Options           []NormalizedOption
	HasImageWarning   bool
}

type ImportOptions struct {
	TryoutSlug  string
	TryoutTitle string
	DryRun      bool
	SkipImages  bool
	HTTPClient  *http.Client
}

type ImportReport struct {
	SourceFilename  string   `json:"source_filename"`
	FileSHA256      string   `json:"file_sha256"`
	TotalRows       int      `json:"total_rows"`
	ImportedRows    int      `json:"imported_rows"`
	SkippedExisting bool     `json:"skipped_existing"`
	ImageMirrored   int      `json:"image_mirrored"`
	ImageFailures   int      `json:"image_failures"`
	TryoutSlug      string   `json:"tryout_slug,omitempty"`
	Warnings        []string `json:"warnings,omitempty"`
}

type QuestionImportService struct{}

func NewQuestionImportService() *QuestionImportService {
	return &QuestionImportService{}
}

// MapCategoryToSubtest maps subtest names or topic categories (plus SKD question number ranges 1-30/31-65/66-110) to TWK/TIU/TKP.
func MapCategoryToSubtest(raw string, rowNum int) (string, error) {
	norm := strings.ToLower(strings.TrimSpace(raw))
	switch {
	case norm == "twk" ||
		strings.Contains(norm, "wawasan kebangsaan") ||
		strings.Contains(norm, "nasionalisme") ||
		strings.Contains(norm, "integritas") ||
		strings.Contains(norm, "bela negara") ||
		strings.Contains(norm, "pilar negara") ||
		strings.Contains(norm, "konsensus") ||
		strings.Contains(norm, "bahasa indonesia"):
		return "TWK", nil
	case norm == "tiu" ||
		strings.Contains(norm, "intelegensi umum") ||
		strings.Contains(norm, "verbal") ||
		strings.Contains(norm, "numerik") ||
		strings.Contains(norm, "figural") ||
		strings.Contains(norm, "silogisme") ||
		strings.Contains(norm, "penalaran"):
		return "TIU", nil
	case norm == "tkp" ||
		strings.Contains(norm, "karakteristik pribadi") ||
		strings.Contains(norm, "pelayanan publik") ||
		strings.Contains(norm, "jejaring kerja") ||
		strings.Contains(norm, "sosial budaya") ||
		strings.Contains(norm, "teknologi informasi") ||
		strings.Contains(norm, "profesionalisme") ||
		strings.Contains(norm, "radikalisme"):
		return "TKP", nil
	}
	if rowNum >= 1 && rowNum <= 30 {
		return "TWK", nil
	}
	if rowNum >= 31 && rowNum <= 65 {
		return "TIU", nil
	}
	if rowNum >= 66 && rowNum <= 110 {
		return "TKP", nil
	}
	return "", fmt.Errorf("kategori tidak dikenali: %q", raw)
}

// ParseAndValidateRawJSON parses and validates a slice of raw questions without touching DB or network.
func ParseAndValidateRawJSON(rawBytes []byte, batchKeyPrefix string) ([]NormalizedQuestion, error) {
	var items []RawQuestionJSON
	if err := json.Unmarshal(rawBytes, &items); err != nil {
		return nil, fmt.Errorf("format JSON tidak valid: %w", err)
	}
	if len(items) == 0 {
		return nil, errors.New("berkas JSON tidak memiliki soal")
	}

	keysOrder := []string{"A", "B", "C", "D", "E"}
	seenNo := make(map[int]bool, len(items))
	out := make([]NormalizedQuestion, 0, len(items))

	for idx, it := range items {
		rowNum := it.No
		if rowNum <= 0 {
			rowNum = idx + 1
		}
		if seenNo[rowNum] {
			return nil, fmt.Errorf("baris ke-%d: nomor soal duplikat (%d)", idx+1, rowNum)
		}
		seenNo[rowNum] = true

		subtest, err := MapCategoryToSubtest(it.Category, rowNum)
		if err != nil {
			return nil, fmt.Errorf("soal #%d: %w", rowNum, err)
		}

		extraQImages, extraPImages := parseFlexibleImages(it.Images)
		mergedQImages := mergeUniqueStrings(it.QuestionImages, extraQImages)
		mergedPImages := mergeUniqueStrings(it.PembahasanImages, extraPImages)
		qText := strings.TrimSpace(it.Question)
		if qText == "" && len(mergedQImages) == 0 && len(it.OptionImages) == 0 {
			return nil, fmt.Errorf("soal #%d: teks soal dan gambar soal kosong", rowNum)
		}

		if len(it.Options) < 5 {
			return nil, fmt.Errorf("soal #%d: opsi jawaban A-E tidak lengkap", rowNum)
		}

		normOpts := make([]NormalizedOption, 0, 5)
		if subtest == "TKP" {
			correct := strings.ToUpper(strings.TrimSpace(it.CorrectAnswer))
			hasValidCorrect := correct == "A" || correct == "B" || correct == "C" || correct == "D" || correct == "E"
			if len(it.Points) == 0 && !hasValidCorrect {
				return nil, fmt.Errorf("soal #%d (TKP): objek points bobot 1-5 wajib diisi", rowNum)
			}
			for _, k := range keysOrder {
				txt, hasOpt := it.Options[k]
				if !hasOpt {
					return nil, fmt.Errorf("soal #%d (TKP): opsi %s tidak ditemukan", rowNum, k)
				}
				pts, hasPts := it.Points[k]
				if hasPts {
					if pts < 1 || pts > 5 {
						return nil, fmt.Errorf("soal #%d (TKP): bobot points[%s]=%d harus bernilai 1..5", rowNum, k, pts)
					}
				} else if hasValidCorrect {
					if k == correct {
						pts = 5
					} else {
						pts = 1
					}
				} else {
					return nil, fmt.Errorf("soal #%d (TKP): bobot points[%s] tidak ditemukan", rowNum, k)
				}
				normOpts = append(normOpts, NormalizedOption{
					Key:         k,
					Text:        strings.TrimSpace(txt),
					Images:      cleanStrings(it.OptionImages[k]),
					ScoreWeight: pts,
				})
			}
		} else {
			correct := strings.ToUpper(strings.TrimSpace(it.CorrectAnswer))
			if correct != "A" && correct != "B" && correct != "C" && correct != "D" && correct != "E" {
				return nil, fmt.Errorf("soal #%d (%s): correctAnswer %q harus salah satu dari A-E", rowNum, subtest, it.CorrectAnswer)
			}
			for _, k := range keysOrder {
				txt, hasOpt := it.Options[k]
				if !hasOpt {
					return nil, fmt.Errorf("soal #%d (%s): opsi %s tidak ditemukan", rowNum, subtest, k)
				}
				weight := 0
				if k == correct {
					weight = 5
				}
				normOpts = append(normOpts, NormalizedOption{
					Key:         k,
					Text:        strings.TrimSpace(txt),
					Images:      cleanStrings(it.OptionImages[k]),
					ScoreWeight: weight,
				})
			}
		}

		srcKey := fmt.Sprintf("%s:%d", batchKeyPrefix, rowNum)
		out = append(out, NormalizedQuestion{
			No:                rowNum,
			SourceKey:         srcKey,
			Subtest:           subtest,
			Category:          NormalizeQuestionCategory(it.Category),
			QuestionText:      qText,
			QuestionImages:    mergedQImages,
			ExplanationText:   strings.TrimSpace(it.Pembahasan),
			ExplanationImages: mergedPImages,
			Options:           normOpts,
		})
	}
	return out, nil
}

func (s *QuestionImportService) ImportFile(filePath string, opts ImportOptions) (*ImportReport, error) {
	rawBytes, err := os.ReadFile(filePath)
	if err != nil {
		return nil, fmt.Errorf("gagal membaca berkas %s: %w", filePath, err)
	}
	sum := sha256.Sum256(rawBytes)
	fileHash := hex.EncodeToString(sum[:])
	baseName := filepath.Base(filePath)
	batchPrefix := fileHash[:16]

	normalized, err := ParseAndValidateRawJSON(rawBytes, batchPrefix)
	if err != nil {
		return nil, err
	}

	report := &ImportReport{
		SourceFilename: baseName,
		FileSHA256:     fileHash,
		TotalRows:      len(normalized),
	}

	if opts.DryRun {
		return report, nil
	}

	// Idempotency check: if file_sha256 was already imported, reuse existing questions (and optionally attach to tryout)
	var existingBatch models.ImportBatch
	if err := facades.Orm().Query().Where("file_sha256 = ?", fileHash).First(&existingBatch); err == nil && existingBatch.ID > 0 {
		report.SkippedExisting = true
		report.ImportedRows = existingBatch.ImportedRows
		report.ImageFailures = existingBatch.ImageFailures
		if opts.TryoutSlug != "" {
			var existingQs []models.Question
			if err := facades.Orm().Query().Where("import_batch_id = ?", existingBatch.ID).Order("id asc").Find(&existingQs); err == nil && len(existingQs) > 0 {
				qids := make([]uint, 0, len(existingQs))
				for _, q := range existingQs {
					qids = append(qids, q.ID)
				}
				if err := s.upsertTryoutPackage(opts.TryoutSlug, opts.TryoutTitle, baseName, qids); err != nil {
					return nil, err
				}
				report.TryoutSlug = opts.TryoutSlug
			}
		}
		return report, nil
	}

	client := opts.HTTPClient
	if client == nil {
		client = &http.Client{Timeout: 15 * time.Second}
	}
	urlCache := make(map[string]string)

	mirrorList := func(urls []string, qNo int, label string) ([]string, bool) {
		if len(urls) == 0 {
			return []string{}, false
		}
		res := make([]string, 0, len(urls))
		hadWarn := false
		for _, u := range urls {
			if opts.SkipImages {
				res = append(res, u)
				continue
			}
			if cached, ok := urlCache[u]; ok {
				res = append(res, cached)
				continue
			}
			relPath, mErr := s.mirrorSingleImage(client, u)
			if mErr != nil {
				hadWarn = true
				report.ImageFailures++
				report.Warnings = append(report.Warnings, fmt.Sprintf("soal #%d (%s): gagal unduh %s: %v", qNo, label, u, mErr))
				continue
			}
			urlCache[u] = relPath
			report.ImageMirrored++
			res = append(res, relPath)
		}
		return res, hadWarn
	}

	for i := range normalized {
		nq := &normalized[i]
		qImgs, w1 := mirrorList(nq.QuestionImages, nq.No, "questionImages")
		eImgs, w2 := mirrorList(nq.ExplanationImages, nq.No, "pembahasanImages")
		nq.QuestionImages = qImgs
		nq.ExplanationImages = eImgs
		if w1 || w2 {
			nq.HasImageWarning = true
		}
		for j := range nq.Options {
			oImgs, w3 := mirrorList(nq.Options[j].Images, nq.No, "optionImages."+nq.Options[j].Key)
			nq.Options[j].Images = oImgs
			if w3 {
				nq.HasImageWarning = true
			}
		}
	}

	insertedQIDs := make([]uint, 0, len(normalized))
	now := time.Now()

	err = facades.Orm().Transaction(func(tx orm.Query) error {
		batch := models.ImportBatch{
			SourceFilename: baseName,
			FileSHA256:     fileHash,
			TotalRows:      len(normalized),
			ImportedRows:   len(normalized),
			ImageFailures:  report.ImageFailures,
			CreatedAt:      now,
		}
		if err := tx.Create(&batch); err != nil {
			return err
		}

		for _, nq := range normalized {
			qImgJSON, _ := json.Marshal(nq.QuestionImages)
			eImgJSON, _ := json.Marshal(nq.ExplanationImages)
			srcKey := nq.SourceKey
			qModel := models.Question{
				ImportBatchID:     &batch.ID,
				SourceKey:         &srcKey,
				Subtest:           nq.Subtest,
				Category:          nq.Category,
				QuestionText:      nq.QuestionText,
				QuestionImages:    string(qImgJSON),
				ExplanationText:   nq.ExplanationText,
				ExplanationImages: string(eImgJSON),
				HasImageWarning:   nq.HasImageWarning,
				CreatedAt:         now,
				UpdatedAt:         now,
			}
			if err := tx.Create(&qModel); err != nil {
				return err
			}
			insertedQIDs = append(insertedQIDs, qModel.ID)

			for _, opt := range nq.Options {
				oImgJSON, _ := json.Marshal(opt.Images)
				optModel := models.QuestionOption{
					QuestionID:   qModel.ID,
					OptionKey:    opt.Key,
					OptionText:   opt.Text,
					OptionImages: string(oImgJSON),
					ScoreWeight:  opt.ScoreWeight,
				}
				if err := tx.Create(&optModel); err != nil {
					return err
				}
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}

	report.ImportedRows = len(insertedQIDs)

	tryoutSlug := strings.TrimSpace(opts.TryoutSlug)
	if tryoutSlug == "" && len(insertedQIDs) == 110 {
		// Automatically assemble a 110-question CAT tryout slug from filename when importing a full 110-question SKD set
		stem := strings.TrimSuffix(baseName, filepath.Ext(baseName))
		tryoutSlug = sanitizeSlug("tryout-" + stem)
	}
	if tryoutSlug != "" {
		if err := s.upsertTryoutPackage(tryoutSlug, opts.TryoutTitle, baseName, insertedQIDs); err != nil {
			return nil, err
		}
		report.TryoutSlug = tryoutSlug
	}

	return report, nil
}

func (s *QuestionImportService) upsertTryoutPackage(slug, title, fallbackName string, questionIDs []uint) error {
	slug = sanitizeSlug(slug)
	title = strings.TrimSpace(title)
	if title == "" {
		stem := strings.TrimSuffix(fallbackName, filepath.Ext(fallbackName))
		title = "Simulasi Tryout CAT SKD — " + strings.ReplaceAll(stem, "_", " ")
	}
	duration := 6000 // 100 minutes standard CAT SKD
	if len(questionIDs) <= 20 {
		duration = len(questionIDs) * 90
	}

	return facades.Orm().Transaction(func(tx orm.Query) error {
		var ass models.Assessment
		if err := tx.Where("slug = ?", slug).First(&ass); err != nil || ass.ID == 0 {
			ass = models.Assessment{
				Slug:            slug,
				Title:           title,
				Mode:            models.AssessmentModeCatTryout,
				DurationSeconds: duration,
				QuestionCount:   len(questionIDs),
				PgTWK:           65,
				PgTIU:           80,
				PgTKP:           166,
				IsPublished:     true,
				CreatedAt:       time.Now(),
				UpdatedAt:       time.Now(),
			}
			if err := tx.Create(&ass); err != nil {
				return err
			}
		} else {
			if _, err := tx.Model(&ass).Where("id = ?", ass.ID).Update(map[string]any{
				"title":            title,
				"question_count":   len(questionIDs),
				"duration_seconds": duration,
				"updated_at":       time.Now(),
			}); err != nil {
				return err
			}
			if _, err := tx.Where("assessment_id = ?", ass.ID).Delete(&models.AssessmentQuestion{}); err != nil {
				return err
			}
		}

		for idx, qid := range questionIDs {
			if _, err := tx.Exec(`
				INSERT INTO assessment_questions (assessment_id, question_id, seq_no)
				VALUES (?, ?, ?)
			`, ass.ID, qid, idx+1); err != nil {
				return err
			}
		}
		return nil
	})
}

func (s *QuestionImportService) mirrorSingleImage(client *http.Client, rawURL string) (string, error) {
	parsed, err := url.Parse(strings.TrimSpace(rawURL))
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
		return "", fmt.Errorf("URL gambar tidak valid: %q", rawURL)
	}

	urlSum := sha256.Sum256([]byte(parsed.String()))
	hashName := hex.EncodeToString(urlSum[:16])

	disk := facades.Storage().Disk("public")
	// Check if already mirrored under common image extensions
	for _, ext := range []string{".png", ".jpg", ".webp", ".gif"} {
		candidate := "questions/" + hashName + ext
		if disk.Exists(candidate) {
			return candidate, nil
		}
	}

	req, err := http.NewRequest(http.MethodGet, parsed.String(), nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("User-Agent", "mauCASN-Importer/1.0")

	resp, err := client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", fmt.Errorf("HTTP status %d", resp.StatusCode)
	}

	limited := io.LimitReader(resp.Body, MaxMirroredImageBytes+1)
	data, err := io.ReadAll(limited)
	if err != nil {
		return "", err
	}
	if len(data) == 0 {
		return "", errors.New("payload gambar kosong")
	}
	if len(data) > MaxMirroredImageBytes {
		return "", errors.New("ukuran gambar melebihi batas 5 MB")
	}

	mimeType := http.DetectContentType(data)
	ext := ""
	switch mimeType {
	case "image/png":
		ext = ".png"
	case "image/jpeg":
		ext = ".jpg"
	case "image/webp":
		ext = ".webp"
	case "image/gif":
		ext = ".gif"
	default:
		return "", fmt.Errorf("tipe konten bukan gambar yang didukung (%s)", mimeType)
	}

	relPath := "questions/" + hashName + ext
	if err := disk.Put(relPath, string(data)); err != nil {
		return "", err
	}
	return relPath, nil
}

func cleanStrings(in []string) []string {
	if len(in) == 0 {
		return []string{}
	}
	out := make([]string, 0, len(in))
	for _, s := range in {
		trimmed := strings.TrimSpace(s)
		if trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}

func parseFlexibleImages(rawList []json.RawMessage) (qImgs []string, pImgs []string) {
	for _, raw := range rawList {
		var asStr string
		if err := json.Unmarshal(raw, &asStr); err == nil {
			if s := strings.TrimSpace(asStr); s != "" {
				qImgs = append(qImgs, s)
			}
			continue
		}
		var asObj struct {
			Part string `json:"part"`
			Src  string `json:"src"`
		}
		if err := json.Unmarshal(raw, &asObj); err == nil {
			s := strings.TrimSpace(asObj.Src)
			if s == "" {
				continue
			}
			if strings.Contains(strings.ToLower(asObj.Part), "pembahasan") {
				pImgs = append(pImgs, s)
			} else {
				qImgs = append(qImgs, s)
			}
		}
	}
	return qImgs, pImgs
}

func mergeUniqueStrings(a, b []string) []string {
	seen := make(map[string]bool)
	out := make([]string, 0, len(a)+len(b))
	for _, list := range [][]string{cleanStrings(a), cleanStrings(b)} {
		for _, s := range list {
			if !seen[s] {
				seen[s] = true
				out = append(out, s)
			}
		}
	}
	return out
}

func sanitizeSlug(raw string) string {
	lower := strings.ToLower(strings.TrimSpace(raw))
	var b strings.Builder
	lastDash := false
	for _, r := range lower {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
			lastDash = false
		} else if !lastDash && b.Len() > 0 {
			b.WriteByte('-')
			lastDash = true
		}
	}
	return strings.Trim(b.String(), "-")
}

// NormalizeQuestionCategory cleans raw scraped category labels into consistent subtopic names.
func NormalizeQuestionCategory(raw string) string {
	cleaned := strings.TrimSpace(raw)
	switch strings.ToLower(cleaned) {
	case "", "twk", "tes wawasan kebangsaan", "tiu", "tes intelegensi umum", "tkp", "tes karakteristik pribadi":
		return "Umum"
	case "teknologi informasi dan komunkasi":
		return "Teknologi Informasi dan Komunikasi"
	default:
		return cleaned
	}
}
