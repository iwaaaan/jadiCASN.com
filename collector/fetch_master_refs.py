"""Fetch Indonesian provinces/regencies (wilayah.id) and universities (eightfold28) into public/data/."""

from __future__ import annotations

import csv
import io
import json
import re
import urllib.request
from pathlib import Path

PROVINCES_URL = "https://wilayah.id/api/provinces.json"
REGENCIES_URL = "https://wilayah.id/api/regencies/{code}.json"
UNIV_CSV_URL = "https://raw.githubusercontent.com/eightfold28/scraping-dikti/master/data_univ.csv"


def get_bytes(url: str, timeout: int = 20) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "mauCASN-master-fetcher/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def main() -> int:
    out_dir = Path("public/data")
    out_dir.mkdir(parents=True, exist_ok=True)

    provs = json.loads(get_bytes(PROVINCES_URL).decode("utf-8")).get("data") or []
    wilayah = []
    for p in provs:
        code = str(p.get("code") or "").strip()
        name = str(p.get("name") or "").strip()
        if not code or not name:
            continue
        regs = json.loads(get_bytes(REGENCIES_URL.format(code=code)).decode("utf-8")).get("data") or []
        reg_names = [str(r.get("name") or "").strip() for r in regs if str(r.get("name") or "").strip()]
        wilayah.append({"code": code, "name": name, "regencies": reg_names})

    (out_dir / "wilayah.json").write_text(
        json.dumps(wilayah, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    csv_text = get_bytes(UNIV_CSV_URL).decode("utf-8", errors="replace")
    reader = csv.DictReader(io.StringIO(csv_text))
    seen: set[str] = set()
    universities: list[str] = []
    for row in reader:
        name = str(row.get("univ_name") or "").strip()
        if name and name not in seen:
            seen.add(name)
            universities.append(name)

    (out_dir / "universities.json").write_text(
        json.dumps(universities, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    total_regencies = sum(len(w["regencies"]) for w in wilayah)
    print(f"Saved {len(wilayah)} provinces, {total_regencies} regencies -> {out_dir / 'wilayah.json'}")
    print(f"Saved {len(universities)} universities -> {out_dir / 'universities.json'}")

    formations_file = Path("dataset/2026/formasi-all.json")
    if formations_file.exists():
        rows = json.loads(formations_file.read_text(encoding="utf-8"))
        prodis: set[str] = set()
        prefix_re = re.compile(
            r"^(S-1|S-2|S-3|D-IV|D-III|D-II|D-I|PROFESI|SPESIALIS|SMK|SMA|SLTA|DIPLOMA [IV]+)\s+",
            re.IGNORECASE,
        )
        for r in rows:
            for part in (r.get("nama_pendidikan") or "").split("|"):
                cleaned = prefix_re.sub("", part.strip()).strip()
                if len(cleaned) >= 2:
                    prodis.add(cleaned.title())
        sorted_prodis = sorted(prodis)
        (out_dir / "study_programs.json").write_text(
            json.dumps(sorted_prodis, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        print(f"Saved {len(sorted_prodis)} study programs -> {out_dir / 'study_programs.json'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
