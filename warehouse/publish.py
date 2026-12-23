"""Export the gold tables to Parquet for the website.

The site reads these files and never opens the warehouse, so it cannot block the sync or reach
the real character names in bronze.
"""

import argparse
import os
from pathlib import Path

import duckdb

DATA = Path(__file__).resolve().parent / "data"
WAREHOUSE = Path(os.environ.get("FF14_WAREHOUSE", DATA / "ff14_pf.duckdb"))
GOLD = DATA / "gold"


def publish(warehouse, out):
    out.mkdir(parents=True, exist_ok=True)
    con = duckdb.connect(str(warehouse), read_only=True)
    tables = [
        name
        for (name,) in con.execute(
            "SELECT table_name FROM information_schema.tables WHERE table_schema = 'gold'"
        ).fetchall()
    ]
    for table in tables:
        partial = out / f"{table}.partial"
        con.execute(f"COPY gold.{table} TO '{partial.as_posix()}' (FORMAT parquet)")
        partial.replace(out / f"{table}.parquet")  # readers see the old file or the new one
    con.close()
    return tables


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", type=Path, default=WAREHOUSE)
    parser.add_argument("--out", type=Path, default=GOLD)
    args = parser.parse_args()
    print(f"Published {len(publish(args.db, args.out))} tables to {args.out}")
