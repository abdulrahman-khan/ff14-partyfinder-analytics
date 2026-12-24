"""Builds the real dbt project on a tiny warehouse and checks the rules that are easy to break."""

import os
import subprocess
import sys
from datetime import datetime, timedelta
from pathlib import Path

import duckdb
import pytest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / "sync"))
import sync  # noqa: E402

START = datetime(2026, 12, 22, 7, 0)  # Tuesday, one hour before the weekly reset
DUTY = "The Epic of Alexander (Ultimate)"
SLOTS = '[{"roles": ["tank"], "filled": false}, {"roles": ["dps"], "filled": true}]'


def snapshot(listing_id, minute, filled, updated="now", **extra):
    return {
        "listing_id": listing_id,
        "scraped_at": START + timedelta(minutes=minute),
        "slots_filled": filled,
        "updated_at": updated,
        "duty": DUTY,
        "description": "[Practice] hi",
        "creator": "Real Name",
        "creator_server": "Cactuar",
        "world": "Gilgamesh",
        "slots_total": 8,
        "slot_details": SLOTS,
        "expires_in": "in an hour",
        "min_ilvl": 700,
        "source_file": "raw/x.json",
    } | extra


ROWS = [
    # reaches 7/8 after 15 minutes, then sits unchanged until the timer removes it
    snapshot("filled", 0, 5),
    snapshot("filled", 15, 7),
    snapshot("filled", 30, 7, "15 minutes ago"),
    snapshot("filled", 45, 7, "30 minutes ago"),
    snapshot("partial", 0, 3),
    snapshot("partial", 15, 4),
    snapshot("flash", 0, 7),
    # the same listing posted again after a long gap is a new session
    snapshot("again", 0, 2),
    snapshot("again", 120, 2),
    # shown twice in one scrape: the freshest copy counts
    snapshot("twice", 0, 2, "40 minutes ago", world="Behemoth"),
    snapshot("twice", 0, 6, "a minute ago"),
    snapshot("no_home", 0, 1, creator_server="Nowhere"),
    snapshot("raid", 0, 7, slots_total=24),
    snapshot("raid", 15, 7, slots_total=24),
    # two scrapers ran at once: the second copy must not make this look seen twice
    snapshot("double", 45, 7, source_file="raw/2026/12/22/074500.json"),
    snapshot("double", 45.5, 7, source_file="raw/2026/12/22/074530.json"),
    snapshot("live", 180, 1),
    snapshot("live", 195, 1),
]


def dbt_build(path):
    result = subprocess.run(
        [sys.executable, "-m", "dbt.cli.main", "build", "--no-use-colors"],
        cwd=HERE / "dbt",
        env=os.environ
        | {
            "FF14_WAREHOUSE": str(path),
            "DBT_TARGET_PATH": str(path.parent / "target"),
            "DBT_LOG_PATH": str(path.parent / "logs"),
            "PYTHONUTF8": "1",
        },
        capture_output=True,
        encoding="utf-8",
    )
    assert result.returncode == 0, result.stdout[-3000:]


@pytest.fixture(scope="module")
def warehouse(tmp_path_factory):
    path = tmp_path_factory.mktemp("warehouse") / "test.duckdb"
    con = sync.connect(path)
    con.executemany(
        f"INSERT INTO bronze.raw_listings ({', '.join(ROWS[0])}) "
        f"VALUES ({', '.join('?' * len(ROWS[0]))})",
        [list(row.values()) for row in ROWS],
    )
    sync.record_load(con, "raw/2026/12/22/070000.json", "completed", START, 1000, 10)
    sync.record_load(con, "raw/2026/12/22/074500.json", "completed", ROWS[3]["scraped_at"], 1000, 1)
    double = START + timedelta(minutes=45.5)
    sync.record_load(con, "raw/2026/12/22/074530.json", "completed", double, 1000, 1)
    con.close()
    dbt_build(path)
    con = duckdb.connect(str(path), read_only=True)
    yield con
    con.close()


def session(con, listing_id, *columns):
    return con.execute(
        f"SELECT {', '.join(columns)} FROM silver.fct_listing_lifecycle "
        "WHERE listing_id = ? ORDER BY session_start",
        [listing_id],
    ).fetchall()


def test_outcomes(warehouse):
    expected = {
        "filled": ["filled"],
        "partial": ["expired_partial"],
        "flash": ["flash"],
        "again": ["flash", "flash"],
        "raid": ["multiparty"],
        "live": ["live"],
    }
    for listing_id, outcomes in expected.items():
        assert [o for (o,) in session(warehouse, listing_id, "outcome")] == outcomes, listing_id


def test_time_to_fill_stops_at_the_last_real_update(warehouse):
    assert session(warehouse, "filled", "observed_lifetime_min", "time_to_full_min") == [(45, 15)]


def test_repeated_listing_keeps_the_freshest_copy(warehouse):
    rows = warehouse.execute(
        "SELECT slots_filled, pf_datacenter FROM silver.fct_listings WHERE listing_id = 'twice'"
    ).fetchall()
    assert rows == [(6, "Aether")]


def test_overlapping_scrapes_count_once(warehouse):
    assert session(warehouse, "double", "n_snapshots", "outcome") == [(1, "flash")]


def test_unknown_home_world_is_not_counted_as_travel(warehouse):
    assert session(warehouse, "no_home", "is_traveller", "is_voyager") == [(None, None)]


def test_reset_week_changes_at_0800_utc(warehouse):
    before, after = session(warehouse, "again", "reset_week::VARCHAR")
    assert (before[0], after[0]) == ("2026-12-15", "2026-12-22")


def test_scrape_health_counts_missed_scrapes(warehouse):
    assert warehouse.execute(
        "SELECT scrapes_expected, scrapes_received, scrapes_missed FROM gold.mart_scrape_health"
    ).fetchall() == [(4, 2, 2)]


def test_builds_on_an_empty_warehouse(tmp_path):
    path = tmp_path / "empty.duckdb"
    sync.connect(path).close()
    dbt_build(path)
