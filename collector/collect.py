"""Phase 1 SSCASN BKN public formation collector (stdlib-only, resumable, SHA-256 deduplicated)."""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import hashlib
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

BASE_API = "https://api-rekrutmen.bkn.go.id/portal/api"
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json",
    "Origin": "https://sscasn.bkn.go.id",
    "Referer": "https://sscasn.bkn.go.id/",
}

CSV_FIELDS = [
    "id",
    "event_id",
    "nama_event",
    "rekrutmen_id",
    "instansi",
    "jenis_pengadaan",
    "jenis_formasi",
    "periode",
    "jabatan_kode",
    "nama_jabatan",
    "group_pendidikan",
    "nama_pendidikan",
    "lokasi_formasi",
    "is_disabilitas",
    "jumlah",
    "usia_min",
    "usia_max",
    "penghasilan_min",
    "penghasilan_max",
    "is_butuh_str",
    "persyaratan_count",
    "structure_hash",
]


def fetch_json_with_retry(url: str, timeout: int = 300, retries: int = 3) -> dict:
    last_err: Exception | None = None
    for attempt in range(1, retries + 1):
        req = urllib.request.Request(url, headers=HEADERS)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as err:
            last_err = err
            if err.code == 429 or err.code >= 500:
                retry_after = err.headers.get("Retry-After") if err.headers else None
                wait = int(retry_after) if retry_after and retry_after.isdigit() else 2**attempt
                print(f"  HTTP {err.code} on {url}; retrying in {wait}s (attempt {attempt}/{retries})...")
                time.sleep(wait)
                continue
            raise
        except Exception as err:
            last_err = err
            wait = 2**attempt
            print(f"  {type(err).__name__} on {url}; retrying in {wait}s (attempt {attempt}/{retries})...")
            time.sleep(wait)
    raise RuntimeError(f"Failed fetching {url} after {retries} attempts: {last_err}")


def parse_optional_bool(val: object) -> bool | None:
    if val is None:
        return None
    if isinstance(val, bool):
        return val
    if isinstance(val, (int, float)):
        return bool(val)
    s = str(val).strip().lower()
    if s in ("1", "true", "ya", "yes"):
        return True
    if s in ("0", "false", "tidak", "no"):
        return False
    return None


def compute_structure_hash(row: dict) -> str:
    canonical = json.dumps(row, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def normalize_and_deduplicate(raw_rows: list[dict]) -> tuple[list[dict], int]:
    seen: dict[str, dict] = {}
    duplicates = 0
    for item in raw_rows:
        fid = str(item.get("id") or "").strip()
        if not fid:
            continue
        if fid in seen:
            duplicates += 1
            continue
        clean = {
            "id": fid,
            "event_id": str(item.get("event_id") or "").strip(),
            "nama_event": str(item.get("nama_event") or "").strip(),
            "rekrutmen_id": str(item.get("rekrutmen_id") or "").strip(),
            "instansi": str(item.get("instansi") or "").strip(),
            "jenis_pengadaan": str(item.get("jenis_pengadaan") or "").strip(),
            "jenis_formasi": str(item.get("jenis_formasi") or "").strip(),
            "periode": int(item.get("periode") or 0),
            "jabatan_kode": str(item.get("jabatan_kode") or "").strip(),
            "nama_jabatan": str(item.get("nama_jabatan") or "").strip(),
            "group_pendidikan": str(item.get("group_pendidikan") or "").strip(),
            "nama_pendidikan": str(item.get("nama_pendidikan") or "").strip(),
            "lokasi_formasi": str(item.get("lokasi_formasi") or "").strip(),
            "is_disabilitas": parse_optional_bool(item.get("is_disabilitas")),
            "jumlah": int(item.get("jumlah") or 0),
            "usia_min": item.get("usia_min"),
            "usia_max": item.get("usia_max"),
            "jobdesc": str(item.get("jobdesc") or "").strip(),
            "penghasilan_min": item.get("penghasilan_min"),
            "penghasilan_max": item.get("penghasilan_max"),
            "is_butuh_str": parse_optional_bool(item.get("is_butuh_str")),
            "persyaratan": item.get("persyaratan") if isinstance(item.get("persyaratan"), list) else [],
        }
        clean["structure_hash"] = compute_structure_hash(clean)
        seen[fid] = clean
    return list(seen.values()), duplicates


def export_dataset(rows: list[dict], events: list[dict], duplicates: int, out_dir: Path) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    json_path = out_dir / "formasi-all.json"
    csv_path = out_dir / "formasi-all.csv"
    meta_path = out_dir / "metadata.json"

    json_bytes = json.dumps(rows, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    json_path.write_bytes(json_bytes)

    with csv_path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=CSV_FIELDS)
        writer.writeheader()
        for row in rows:
            flat = {k: row.get(k) for k in CSV_FIELDS if k != "persyaratan_count"}
            flat["persyaratan_count"] = len(row.get("persyaratan") or [])
            writer.writerow(flat)

    meta = {
        "synced_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "total_rows": len(rows),
        "total_quota": sum(int(r.get("jumlah") or 0) for r in rows),
        "duplicates_skipped": duplicates,
        "events": events,
        "file_sha256": hashlib.sha256(json_bytes).hexdigest(),
    }
    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return json_path


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Collect SSCASN BKN public formations.")
    parser.add_argument("--out-dir", default="dataset/2026", help="Output directory")
    parser.add_argument("--resume", action="store_true", help="Reuse cached raw-{event_id}.json files")
    args = parser.parse_args(argv)

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    events_payload = fetch_json_with_retry(f"{BASE_API}/event", timeout=30)
    events = events_payload.get("data") or []
    if not events:
        print("No active events returned by SSCASN.")
        return 1

    all_raw: list[dict] = []
    event_summaries: list[dict] = []
    for ev in events:
        event_id = str(ev.get("event_id") or ev.get("id") or "").strip()
        if not event_id:
            continue
        raw_cache = out_dir / f"raw-{event_id}.json"
        if args.resume and raw_cache.exists():
            print(f"Resuming cached {raw_cache}...")
            rows = json.loads(raw_cache.read_text(encoding="utf-8"))
        else:
            url = f"{BASE_API}/spf/{urllib.parse.quote(event_id, safe='')}"
            print(f"Fetching {ev.get('nama_event', event_id)} ({url})...")
            payload = fetch_json_with_retry(url, timeout=300)
            if payload.get("error") is not False or not isinstance(payload.get("data"), list):
                raise RuntimeError(f"Unexpected spf payload for {event_id}: {payload.get('message')}")
            rows = payload["data"]
            raw_cache.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")

        print(f"  -> {len(rows)} rows")
        all_raw.extend(rows)
        event_summaries.append({
            "event_id": event_id,
            "nama_event": ev.get("nama_event", ""),
            "rows": len(rows),
        })

    normalized, duplicates = normalize_and_deduplicate(all_raw)
    json_path = export_dataset(normalized, event_summaries, duplicates, out_dir)
    print(f"Exported {len(normalized)} unique formations (duplicates skipped: {duplicates}) to {json_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
