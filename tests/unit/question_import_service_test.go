package unit

import (
	"bytes"
	"encoding/json"
	"image"
	"image/color"
	"image/png"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"goravel/app/facades"
	"goravel/app/services"
	_ "goravel/tests"
)

func makeTinyPNG(t *testing.T) []byte {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, 2, 2))
	img.Set(0, 0, color.RGBA{R: 5, G: 28, B: 62, A: 255})
	var buf bytes.Buffer
	require.NoError(t, png.Encode(&buf, img))
	return buf.Bytes()
}

func TestParseAndValidateRawJSON_TWK_TIU_TKP(t *testing.T) {
	t.Run("accepts valid TWK/TIU binary and TKP 1-5 weighted items", func(t *testing.T) {
		raw := `[
			{
				"no": 1,
				"category": "Tes Wawasan Kebangsaan",
				"question": "Sikap cinta tanah air adalah...",
				"options": {"A":"Opsi A","B":"Opsi B","C":"Opsi C","D":"Opsi D","E":"Opsi E"},
				"correctAnswer": "E",
				"pembahasan": "Karena E paling tepat."
			},
			{
				"no": 2,
				"category": "Tes Karakteristik Pribadi",
				"question": "Saat warga membutuhkan bantuan mendesak...",
				"options": {"A":"A1","B":"B2","C":"C3","D":"D4","E":"E5"},
				"points": {"A":1,"B":2,"C":3,"D":4,"E":5},
				"pembahasan": "Skor 5 pada E."
			}
		]`
		norm, err := services.ParseAndValidateRawJSON([]byte(raw), "batch1")
		require.NoError(t, err)
		require.Len(t, norm, 2)

		assert.Equal(t, "TWK", norm[0].Subtest)
		assert.Equal(t, 0, norm[0].Options[0].ScoreWeight)
		assert.Equal(t, 5, norm[0].Options[4].ScoreWeight)

		assert.Equal(t, "TKP", norm[1].Subtest)
		assert.Equal(t, 1, norm[1].Options[0].ScoreWeight)
		assert.Equal(t, 3, norm[1].Options[2].ScoreWeight)
		assert.Equal(t, 5, norm[1].Options[4].ScoreWeight)
	})

	t.Run("rejects TKP question missing both points map and correctAnswer", func(t *testing.T) {
		raw := `[
			{
				"no": 66,
				"category": "Tes Karakteristik Pribadi",
				"question": "TKP tanpa points dan correctAnswer",
				"options": {"A":"A","B":"B","C":"C","D":"D","E":"E"},
				"pembahasan": "Invalid TKP"
			}
		]`
		_, err := services.ParseAndValidateRawJSON([]byte(raw), "batch_bad")
		require.Error(t, err)
		assert.Contains(t, err.Error(), "points")
	})

	t.Run("supports topic-level categories and partial TKP points with correctAnswer fallback", func(t *testing.T) {
		raw := `[
			{
				"no": 1,
				"category": "Nasionalisme",
				"question": "Soal Nasionalisme",
				"options": {"A":"A","B":"B","C":"C","D":"D","E":"E"},
				"correctAnswer": "C",
				"pembahasan": "C benar"
			},
			{
				"no": 66,
				"category": "Pelayanan Publik",
				"question": "Soal TKP parsial",
				"options": {"A":"A","B":"B","C":"C","D":"D","E":"E"},
				"correctAnswer": "D",
				"points": {"D": 5},
				"pembahasan": "D skor 5"
			}
		]`
		norm, err := services.ParseAndValidateRawJSON([]byte(raw), "batch_topic")
		require.NoError(t, err)
		require.Len(t, norm, 2)
		assert.Equal(t, "TWK", norm[0].Subtest)
		assert.Equal(t, "TKP", norm[1].Subtest)
		assert.Equal(t, 1, norm[1].Options[0].ScoreWeight)
		assert.Equal(t, 5, norm[1].Options[3].ScoreWeight)
	})
}

func TestQuestionImportService_IdempotencyAndImageMirroring(t *testing.T) {
	pngBytes := makeTinyPNG(t)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/ok.png" {
			w.Header().Set("Content-Type", "image/png")
			_, _ = w.Write(pngBytes)
			return
		}
		http.NotFound(w, r)
	}))
	defer srv.Close()

	payload := []map[string]any{
		{
			"no":               1,
			"category":         "Tes Intelegensi Umum",
			"question":         "Perhatikan pola gambar berikut",
			"options":          map[string]string{"A": "A", "B": "B", "C": "C", "D": "D", "E": "E"},
			"correctAnswer":    "C",
			"pembahasan":       "Pola rotasi 90 derajat",
			"questionImages":   []string{srv.URL + "/ok.png"},
			"pembahasanImages": []string{srv.URL + "/missing-404.png"},
		},
	}
	jsonBytes, err := json.Marshal(payload)
	require.NoError(t, err)

	tmpDir := t.TempDir()
	jsonPath := filepath.Join(tmpDir, "unit_import_sample.json")
	require.NoError(t, os.WriteFile(jsonPath, jsonBytes, 0600))

	// Clean any prior run with same hash
	_, _ = facades.Orm().Query().Exec(`DELETE FROM import_batches WHERE source_filename = 'unit_import_sample.json'`)

	svc := services.NewQuestionImportService()
	rep1, err := svc.ImportFile(jsonPath, services.ImportOptions{
		HTTPClient: srv.Client(),
	})
	require.NoError(t, err)
	assert.False(t, rep1.SkippedExisting)
	assert.Equal(t, 1, rep1.ImportedRows)
	assert.Equal(t, 1, rep1.ImageMirrored)
	assert.Equal(t, 1, rep1.ImageFailures)

	// Second import of identical file must be idempotent (zero duplicate questions)
	rep2, err := svc.ImportFile(jsonPath, services.ImportOptions{
		HTTPClient: srv.Client(),
	})
	require.NoError(t, err)
	assert.True(t, rep2.SkippedExisting)
	assert.Equal(t, 1, rep2.ImportedRows)

	// Cleanup unit test batch
	_, _ = facades.Orm().Query().Exec(`DELETE FROM questions WHERE import_batch_id IN (SELECT id FROM import_batches WHERE source_filename = 'unit_import_sample.json')`)
	_, _ = facades.Orm().Query().Exec(`DELETE FROM import_batches WHERE source_filename = 'unit_import_sample.json'`)
}
