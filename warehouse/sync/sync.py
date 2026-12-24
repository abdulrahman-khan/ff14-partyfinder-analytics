"""Load raw scrapes from GCS (and the old SQLite history) into the DuckDB bronze schema.

Every timestamp is stored as naive UTC, so hour and weekday logic never depends on the machine.
"""

import argparse
import json
import logging
import sqlite3
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import duckdb
import pyarrow as pa
from google.cloud import storage as gcs

log = logging.getLogger("sync")

ROOT = Path(__file__).resolve().parents[2]
WAREHOUSE = ROOT / "warehouse" / "data" / "ff14_pf.duckdb"
SQLITE_FILE = ROOT / "tools" / "xivpf.db"
PROJECT = "ff14-pf-data"
BUCKET = "ff14-pf-data-raw"
BACKFILL_NAME = "sqlite_backfill"
FILES_PER_COMMIT = 48  # half a day of scrapes
DOWNLOAD_THREADS = 8

LISTING_SCHEMA = pa.schema(
    [
        ("listing_id", pa.string()),
        ("duty", pa.string()),
        ("category", pa.string()),
        ("description", pa.string()),
        ("creator", pa.string()),
        ("creator_server", pa.string()),
        ("world", pa.string()),
        ("min_ilvl", pa.int64()),
        ("slots_filled", pa.int64()),
        ("slots_total", pa.int64()),
        ("slot_details", pa.string()),
        ("expires_in", pa.string()),
        ("updated_at", pa.string()),
        ("scraped_at", pa.timestamp("us")),
        ("source_file", pa.string()),
    ]
)

DDL = """
CREATE SCHEMA IF NOT EXISTS bronze;
CREATE TABLE IF NOT EXISTS bronze.raw_listings (
    listing_id VARCHAR, duty VARCHAR, category VARCHAR, description VARCHAR,
    creator VARCHAR, creator_server VARCHAR, world VARCHAR,
    min_ilvl BIGINT, slots_filled BIGINT, slots_total BIGINT,
    slot_details VARCHAR, expires_in VARCHAR, updated_at VARCHAR,
    scraped_at TIMESTAMP, source_file VARCHAR
);
CREATE TABLE IF NOT EXISTS bronze.file_loads (
    file_name VARCHAR PRIMARY KEY, status VARCHAR NOT NULL, scraped_at TIMESTAMP,
    size_bytes BIGINT, row_count BIGINT, loaded_at TIMESTAMP NOT NULL, error VARCHAR
);
CREATE TABLE IF NOT EXISTS bronze.dead_letters (
    file_name VARCHAR PRIMARY KEY, failed_at TIMESTAMP, context VARCHAR, error VARCHAR
);
"""


def utc_now():
    return datetime.now(UTC).replace(tzinfo=None)


def to_utc(value):
    if not value:
        return None
    ts = datetime.fromisoformat(value)
    return ts.astimezone(UTC).replace(tzinfo=None) if ts.tzinfo else ts


def file_time(name):
    """raw/2026/12/22/001610.json -> 2026-12-22 00:16:10"""
    return datetime.strptime(name.split("/", 1)[1], "%Y/%m/%d/%H%M%S.json")


def flatten(payload, source_file):
    rows = []
    for item in payload.get("listings", []):
        row = {field: item.get(field) for field in LISTING_SCHEMA.names}
        slots = item.get("slot_details")
        row["slot_details"] = json.dumps(slots) if slots else None
        row["scraped_at"] = to_utc(item.get("scraped_at") or payload.get("scraped_at"))
        row["source_file"] = source_file
        rows.append(row)
    return pa.Table.from_pylist(rows, schema=LISTING_SCHEMA)


def fetch(blob):
    """Returns (blob, listings table, error); exactly one of the last two is set."""
    try:
        payload = json.loads(blob.download_as_bytes())
        return blob, flatten(payload, blob.name), None
    except Exception as e:
        return blob, None, f"{type(e).__name__}: {e}"


def insert_listings(con, table):
    con.register("incoming", table)
    con.execute("INSERT INTO bronze.raw_listings BY NAME SELECT * FROM incoming")
    con.unregister("incoming")


def record_load(con, name, status, scraped_at, size, rows, error=None):
    con.execute(
        "INSERT OR REPLACE INTO bronze.file_loads VALUES (?, ?, ?, ?, ?, ?, ?)",
        [name, status, scraped_at, size, rows, utc_now(), error],
    )


def commit_batch(con, results):
    """Listings and their file_loads rows land together, so a crash never leaves half a file."""
    tables = [table for _, table, _ in results if table is not None]
    con.execute("BEGIN")
    try:
        if tables:
            insert_listings(con, pa.concat_tables(tables))
        for blob, table, error in results:
            status = "failed" if error else "completed"
            rows = None if error else table.num_rows
            record_load(con, blob.name, status, file_time(blob.name), blob.size, rows, error)
        con.execute("COMMIT")
    except Exception:
        con.execute("ROLLBACK")
        raise


def list_blobs(bucket, folder, since, until):
    return [
        blob
        for blob in bucket.list_blobs(
            prefix=f"{folder}/",
            start_offset=f"{folder}/{since:%Y/%m/%d}/" if since else None,
            end_offset=f"{folder}/{until + timedelta(days=1):%Y/%m/%d}/" if until else None,
        )
        if blob.name.endswith(".json")
    ]


def sync_listings(con, bucket, since, until):
    done = {
        name
        for (name,) in con.execute(
            "SELECT file_name FROM bronze.file_loads WHERE status = 'completed'"
        ).fetchall()
    }
    todo = [b for b in list_blobs(bucket, "raw", since, until) if b.name not in done]
    log.info("%d new files, %.1f MB", len(todo), sum(b.size for b in todo) / 1e6)

    rows = failed = loaded = 0
    with ThreadPoolExecutor(DOWNLOAD_THREADS) as pool:
        for start in range(0, len(todo), FILES_PER_COMMIT):
            results = list(pool.map(fetch, todo[start : start + FILES_PER_COMMIT]))
            commit_batch(con, results)
            for blob, table, error in results:
                if error:
                    failed += 1
                    log.error("%s: %s", blob.name, error)
                else:
                    loaded += 1
                    rows += table.num_rows
            log.info("%d / %d files, %d rows", loaded + failed, len(todo), rows)
    return {"files": loaded, "failed": failed, "rows": rows}


def fetch_dead_letter(blob):
    record = json.loads(blob.download_as_bytes())
    return blob.name, to_utc(record.get("failed_at")), record.get("context"), record.get("error")


def sync_dead_letters(con, bucket, since, until):
    done = {n for (n,) in con.execute("SELECT file_name FROM bronze.dead_letters").fetchall()}
    todo = [b for b in list_blobs(bucket, "dead-letter", since, until) if b.name not in done]
    with ThreadPoolExecutor(DOWNLOAD_THREADS) as pool:
        records = list(pool.map(fetch_dead_letter, todo))
    if records:
        con.executemany("INSERT INTO bronze.dead_letters VALUES (?, ?, ?, ?)", records)
    log.info("%d new failed-scrape records", len(records))
    return len(records)


def valid_json(text):
    try:
        return json.dumps(json.loads(text)) if text else None
    except ValueError:
        return None


def backfill(con, sqlite_file=SQLITE_FILE):
    """One row per listing from before the bucket existed. Safe to run twice."""
    if con.execute(
        "SELECT 1 FROM bronze.file_loads WHERE file_name = ?", [BACKFILL_NAME]
    ).fetchone():
        log.info("SQLite history is already loaded")
        return 0

    src = sqlite3.connect(f"{Path(sqlite_file).resolve().as_uri()}?mode=ro", uri=True)
    src.row_factory = sqlite3.Row
    total = 0
    con.execute("BEGIN")
    try:
        cursor = src.execute("SELECT * FROM pf_listings ORDER BY id")
        while chunk := cursor.fetchmany(50_000):
            rows = [
                dict(row)
                | {
                    "slot_details": valid_json(row["slot_details"]),
                    "scraped_at": to_utc(row["last_seen"]),
                    "source_file": BACKFILL_NAME,
                }
                for row in chunk
            ]
            insert_listings(con, pa.Table.from_pylist(rows, schema=LISTING_SCHEMA))
            total += len(rows)
        size = Path(sqlite_file).stat().st_size
        record_load(con, BACKFILL_NAME, "completed", None, size, total)
        con.execute("COMMIT")
    except Exception:
        con.execute("ROLLBACK")
        raise
    finally:
        src.close()
    log.info("Loaded %d rows of SQLite history", total)
    return total


def first_loaded_day(con):
    """Default start: refills gaps and retries failures without pulling the whole bucket."""
    (first,) = con.execute(
        "SELECT min(scraped_at)::DATE FROM bronze.file_loads WHERE file_name LIKE 'raw/%'"
    ).fetchone()
    return first


def connect(path):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    con = duckdb.connect(str(path))
    con.execute(DDL)
    return con


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--since", type=date.fromisoformat, help="first day to load, YYYY-MM-DD")
    parser.add_argument("--until", type=date.fromisoformat, help="last day to load, YYYY-MM-DD")
    parser.add_argument("--all", action="store_true", help="load the whole bucket (28 GB)")
    parser.add_argument("--backfill", action="store_true", help="only load tools/xivpf.db")
    parser.add_argument("--db", type=Path, default=WAREHOUSE)
    args = parser.parse_args(argv)

    con = connect(args.db)
    try:
        if args.backfill:
            backfill(con)
            return 0
        since = None if args.all else args.since or first_loaded_day(con)
        if not since and not args.all:
            parser.error("the warehouse is empty: pass --since YYYY-MM-DD, or --all")
        bucket = gcs.Client(project=PROJECT).bucket(BUCKET)
        summary = sync_listings(con, bucket, since, args.until)
        summary["dead_letters"] = sync_dead_letters(con, bucket, since, args.until)
        log.info("Done: %s", summary)
        return 1 if summary["failed"] else 0
    finally:
        con.close()


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
    sys.exit(main())
