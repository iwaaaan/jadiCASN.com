import json
import tempfile
import unittest
from pathlib import Path

from collector.collect import export_dataset, normalize_and_deduplicate


class TestCollector(unittest.TestCase):
    def test_normalize_deduplicate_and_export(self):
        raw = [
            {
                "id": "abc-1",
                "event_id": "ev-1",
                "nama_event": "CASN 2026",
                "instansi": "Kementerian Keuangan",
                "nama_jabatan": "Analis Anggaran",
                "jumlah": 5,
                "persyaratan": [{"id": "req-1", "nama": "Ijazah"}],
            },
            {
                "id": "abc-1",  # duplicate
                "event_id": "ev-1",
                "instansi": "Kementerian Keuangan",
                "jumlah": 5,
            },
            {
                "id": "",  # invalid empty id
                "instansi": "Ignored",
            },
        ]
        rows, dupes = normalize_and_deduplicate(raw)
        self.assertEqual(dupes, 1)
        self.assertEqual(len(rows), 1)
        self.assertEqual(len(rows[0]["structure_hash"]), 64)

        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            json_path = export_dataset(rows, [{"event_id": "ev-1", "rows": 1}], dupes, out)
            self.assertTrue(json_path.exists())
            self.assertTrue((out / "formasi-all.csv").exists())
            meta = json.loads((out / "metadata.json").read_text(encoding="utf-8"))
            self.assertEqual(meta["total_rows"], 1)
            self.assertEqual(meta["total_quota"], 5)


if __name__ == "__main__":
    unittest.main()
