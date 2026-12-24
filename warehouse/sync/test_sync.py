import json
import sqlite3
from datetime import date, datetime

import duckdb
import pytest
import sync


class FakeBlob:
    def __init__(self, name, body):
        self.name = name
        self.body = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.size = len(self.body)
        self.downloads = 0

    def download_as_bytes(self):
        self.downloads += 1
        return self.body


class FakeBucket:
    def __init__(self, *blobs):
        self.blobs = sorted(blobs, key=lambda b: b.name)

    def list_blobs(self, prefix, start_offset=None, end_offset=None):
        return [
            b
            for b in self.blobs
            if b.name.startswith(prefix)
            and (not start_offset or b.name >= start_offset)
            and (not end_offset or b.name < end_offset)
        ]


def scrape(name, *ids, **extra):
    listings = [{"listing_id": i, "scraped_at": "2026-12-22T00:16:10+00:00"} | extra for i in ids]
    return FakeBlob(name, {"scraped_at": "2026-12-22T00:16:10+00:00", "listings": listings})


@pytest.fixture
def con():
    con = duckdb.connect()
    con.execute(sync.DDL)
    yield con
    con.close()


def count(con, table):
    return con.execute(f"SELECT count(*) FROM bronze.{table}").fetchone()[0]


def test_loads_listings_and_records_file_stats(con):
    blob = scrape(
        "raw/2026/12/22/001610.json", "a", "b", slots_total=8, slot_details=[{"filled": True}]
    )

    summary = sync.sync_listings(con, FakeBucket(blob), None, None)

    assert summary == {"files": 1, "failed": 0, "rows": 2}
    row = con.execute(
        "SELECT slots_total, slot_details, scraped_at, source_file FROM bronze.raw_listings"
    ).fetchone()
    assert row == (8, '[{"filled": true}]', datetime(2026, 12, 22, 0, 16, 10), blob.name)
    load = con.execute(
        "SELECT status, scraped_at, size_bytes, row_count FROM bronze.file_loads"
    ).fetchone()
    assert load == ("completed", datetime(2026, 12, 22, 0, 16, 10), blob.size, 2)


def test_second_run_skips_loaded_files(con):
    blob = scrape("raw/2026/12/22/001610.json", "a")
    sync.sync_listings(con, FakeBucket(blob), None, None)

    sync.sync_listings(con, FakeBucket(blob), None, None)

    assert blob.downloads == 1
    assert count(con, "raw_listings") == 1


def test_bad_file_is_recorded_and_retried_without_blocking_others(con):
    good = scrape("raw/2026/12/22/001610.json", "a")
    bad = FakeBlob("raw/2026/12/22/003010.json", b"{not json")
    summary = sync.sync_listings(con, FakeBucket(good, bad), None, None)
    assert summary == {"files": 1, "failed": 1, "rows": 1}

    fixed = scrape(bad.name, "b")
    sync.sync_listings(con, FakeBucket(good, fixed), None, None)

    assert count(con, "raw_listings") == 2
    statuses = con.execute("SELECT DISTINCT status FROM bronze.file_loads").fetchall()
    assert statuses == [("completed",)]


def test_wrong_type_fails_only_that_file(con):
    good = scrape("raw/2026/12/22/001610.json", "a")
    bad = scrape("raw/2026/12/22/003010.json", "b", min_ilvl="seven hundred")

    assert sync.sync_listings(con, FakeBucket(good, bad), None, None)["failed"] == 1
    assert count(con, "raw_listings") == 1


def test_failed_commit_leaves_nothing_behind(con, monkeypatch):
    def broken(*args):
        raise RuntimeError("disk full")

    monkeypatch.setattr(sync, "record_load", broken)
    with pytest.raises(RuntimeError):
        sync.sync_listings(con, FakeBucket(scrape("raw/2026/12/22/001610.json", "a")), None, None)

    assert count(con, "raw_listings") == 0


def test_date_range_includes_both_ends(con):
    days = [scrape(f"raw/2026/12/{d}/235900.json", str(d)) for d in (20, 21, 22, 23)]

    sync.sync_listings(con, FakeBucket(*days), date(2026, 12, 21), date(2026, 12, 22))

    ids = con.execute("SELECT listing_id FROM bronze.raw_listings ORDER BY 1").fetchall()
    assert ids == [("21",), ("22",)]
    assert sync.first_loaded_day(con) == date(2026, 12, 21)


def test_listing_time_falls_back_to_file_time_and_converts_to_utc():
    payload = {"scraped_at": "2026-12-22T02:00:00+02:00", "listings": [{"listing_id": "a"}]}

    table = sync.flatten(payload, "f")

    assert table["scraped_at"].to_pylist() == [datetime(2026, 12, 22, 0, 0)]


def test_dead_letters_load_once(con):
    record = {"failed_at": "2026-12-22T00:16:10+00:00", "error": "timeout", "context": "fetch_html"}
    bucket = FakeBucket(FakeBlob("dead-letter/2026/12/22/001610.json", record))

    assert sync.sync_dead_letters(con, bucket, None, None) == 1
    assert sync.sync_dead_letters(con, bucket, None, None) == 0
    assert count(con, "dead_letters") == 1


def test_backfill_uses_last_seen_and_is_safe_to_repeat(con, tmp_path):
    path = tmp_path / "old.db"
    columns = [c for c in sync.LISTING_SCHEMA.names if c not in ("scraped_at", "source_file")]
    old = sqlite3.connect(path)
    old.execute(f"CREATE TABLE pf_listings (id INTEGER, {', '.join(columns)}, last_seen)")
    old.execute(
        "INSERT INTO pf_listings (id, listing_id, slot_details, last_seen) VALUES "
        "(1, 'a', '[1]', '2026-03-01 10:00:00'), (2, 'b', '{broken', '2026-03-02 10:00:00')"
    )
    old.commit()
    old.close()

    assert sync.backfill(con, path) == 2
    assert sync.backfill(con, path) == 0
    rows = con.execute(
        "SELECT listing_id, slot_details, scraped_at FROM bronze.raw_listings ORDER BY 1"
    ).fetchall()
    assert rows == [
        ("a", "[1]", datetime(2026, 3, 1, 10)),
        ("b", None, datetime(2026, 3, 2, 10)),
    ]


def test_empty_warehouse_refuses_to_guess_a_range(tmp_path):
    with pytest.raises(SystemExit):
        sync.main(["--db", str(tmp_path / "new.duckdb")])
