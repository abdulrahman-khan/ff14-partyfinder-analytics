# FFXIV Party Finder Stats

A data pipeline and website that show when Final Fantasy XIV parties fill, how long it takes, and what players are looking for.

**Site:** [ff14.monamoe.dev](https://ff14.monamoe.dev)

Party Finder is the in-game board where players post groups for raids and other content.
Posts disappear once a party fills or gives up, and the game keeps no history.
This project has saved a copy of the public listings on [xivpf.com](https://xivpf.com) every 15 minutes since March 2026, plus an older archive back to February.

It answers questions such as:

- When should I post so my party fills?
- When are the most parties open to join?
- Which role is hardest to find?
- Which fights are gaining or losing players?
- What changed when Party Finder started covering a whole region?

## How it works

```mermaid
flowchart LR
    source[xivpf.com] --> scraper[Scraper<br/>Cloud Run, every 15 min]
    scraper --> bucket[(Raw JSON<br/>Cloud Storage)]
    bucket --> sync[Nightly sync<br/>Python]
    sync --> bronze[(Bronze<br/>DuckDB)]
    bronze --> dbt[dbt models and tests]
    dbt --> gold[(Gold<br/>DuckDB)]
    gold --> parquet[Parquet files]
    parquet --> site[Website<br/>React Router]
```

1. **Scrape.** A Cloud Run job reads the listings and writes one JSON file per run.
2. **Store.** The files are never edited, so everything after them can be rebuilt.
3. **Load.** A nightly job on a home server adds new files to a DuckDB warehouse.
4. **Model.** dbt cleans the rows, joins the copies of each party into one record, and tests the result.
5. **Publish.** The gold tables are exported to Parquet, and the website reads only those files.

## Stack

| Part | Tools |
|---|---|
| Scraper | Python, Cloud Run, Cloud Scheduler, Cloud Storage |
| Infrastructure | Terraform |
| Warehouse | DuckDB, dbt, Python |
| Website | React Router, TypeScript, Tailwind CSS, Recharts |
| Hosting | systemd on a home server, behind a Cloudflare Tunnel |
| Checks | pytest, dbt tests, Vitest, Ruff, Gitleaks, GitHub Actions |

The warehouse first ran on BigQuery and Dataform with a Streamlit dashboard.
It moved to DuckDB and dbt in December 2026, which removed the cost of each query.
The last version of the old code is in the git history.

## Privacy

Character names stay in the bronze layer on the server.
The published files hold no names, player ids or listing descriptions.

## Documentation

- [docs/architecture.md](docs/architecture.md): layout, layers and design decisions
- [docs/data_flow.md](docs/data_flow.md): how a listing becomes a row on the site
- [docs/gold_marts.md](docs/gold_marts.md): every published table
- [docs/commands.md](docs/commands.md): setup, checks and deploys
- [docs/observability.md](docs/observability.md): alerts and logs
- [docs/improvements.md](docs/improvements.md): open work

This is a fan project with no link to Square Enix.
