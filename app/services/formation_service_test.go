package services

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestParseFormationsJSON(t *testing.T) {
	raw := []byte(`[
		{
			"id": "f-1",
			"event_id": "ev-1",
			"instansi": "Kementerian Agama",
			"nama_jabatan": "Analis Hukum",
			"jumlah": 3,
			"persyaratan": [{"id": "r-1", "nama": "Ijazah"}]
		},
		{
			"id": "f-1",
			"instansi": "Kementerian Agama",
			"jumlah": 3
		}
	]`)

	rows, quota, sha, err := ParseFormationsJSON(raw)
	require.NoError(t, err)
	assert.Len(t, rows, 1)
	assert.Equal(t, 3, quota)
	assert.Len(t, sha, 64)
	assert.Len(t, rows[0].StructureHash, 64)
	assert.Equal(t, "f-1", rows[0].ExternalID)

	_, _, _, err = ParseFormationsJSON([]byte(`[{"id": ""}]`))
	assert.Error(t, err)
}
