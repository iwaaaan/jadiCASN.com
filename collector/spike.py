"""Phase 0 Discovery Spike for SSCASN BKN public formation endpoints."""

from __future__ import annotations

import json
import sys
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


def fetch_json(url: str, timeout: int = 30) -> tuple[int, dict[str, str], object]:
    try:
        import httpx  # type: ignore

        with httpx.Client(follow_redirects=True, timeout=timeout, headers=HEADERS) as client:
            resp = client.get(url)
            return resp.status_code, dict(resp.headers), resp.json()
    except ImportError:
        req = urllib.request.Request(url, headers=HEADERS)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.status, dict(resp.headers), json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as err:
            return err.code, dict(err.headers or {}), err.read().decode("utf-8", errors="replace")


def main() -> int:
    event_url = f"{BASE_API}/event"
    status, _, events_payload = fetch_json(event_url)
    print(f"GET {event_url} -> HTTP {status}")
    if status != 200 or not isinstance(events_payload, dict):
        print(f"Unexpected event response: {events_payload}")
        return 1

    events = events_payload.get("data") or []
    print(f"Events count: {len(events)}")
    for ev in events:
        print(f"  - {ev}")

    if not events:
        print("No active events returned by SSCASN.")
        return 0

    out_dir = Path("dataset/2026")
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "events.json").write_text(
        json.dumps(events, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    first_ev = events[0]
    event_id = first_ev.get("id") or first_ev.get("event_id") or first_ev.get("kode")
    if not event_id:
        print(f"Could not determine event_id key from: {list(first_ev.keys())}")
        return 1

    spf_url = f"{BASE_API}/spf/{urllib.parse.quote(str(event_id), safe='')}"
    status, headers, spf_payload = fetch_json(spf_url, timeout=60)
    print(f"\nGET {spf_url} -> HTTP {status}")
    if status != 200 or not isinstance(spf_payload, dict):
        print(f"Unexpected spf response: {spf_payload}")
        return 1

    rows = spf_payload.get("data") or []
    print(f"Total rows in event {event_id}: {len(rows)}")
    if rows and isinstance(rows[0], dict):
        print(f"Actual row keys ({len(rows[0])}): {list(rows[0].keys())}")
        print(f"Sample row[0]: {json.dumps(rows[0], ensure_ascii=False)}")

    sample_file = out_dir / "sample-100.json"
    sample_file.write_text(
        json.dumps(rows[:100], ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"Saved {min(len(rows), 100)} records to {sample_file}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
