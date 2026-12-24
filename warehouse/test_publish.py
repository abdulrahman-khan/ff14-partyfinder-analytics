import duckdb
from publish import publish


def test_publishes_gold_only(tmp_path):
    path = tmp_path / "warehouse.duckdb"
    con = duckdb.connect(str(path))
    con.execute("CREATE SCHEMA bronze")
    con.execute("CREATE SCHEMA gold")
    con.execute("CREATE TABLE bronze.raw_listings AS SELECT 'Real Name' AS creator")
    con.execute("CREATE TABLE gold.mart_a AS SELECT 1 AS n")
    con.close()

    out = tmp_path / "gold"
    assert publish(path, out) == ["mart_a"]
    publish(path, out)  # replaces the files from the last run
    assert [f.name for f in out.iterdir()] == ["mart_a.parquet"]
    assert duckdb.sql(f"SELECT n FROM '{(out / 'mart_a.parquet').as_posix()}'").fetchall() == [(1,)]
