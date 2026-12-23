# Commands

Run everything from the repo root in PowerShell 7.
Reference data loads (duties and worlds) are in [`reference/README.md`](../reference/README.md).

## Setup and checks

```powershell
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements-dev.txt -r services/scraper/requirements.txt -r services/loader/requirements.txt -r services/duty_extractor/requirements.txt -r warehouse/requirements.txt
.venv/Scripts/pre-commit install

.venv/Scripts/ruff check .
.venv/Scripts/ruff format --check .
.venv/Scripts/python -m pytest
```

## Local warehouse (DuckDB + dbt)

The warehouse is `warehouse/data/ff14_pf.duckdb`.
Only one program can write to it at a time.

```powershell
.venv/Scripts/python -m pip install -r warehouse/requirements.txt   # once

# load raw data, from the repo root
.venv/Scripts/python warehouse/sync/sync.py --since 2026-12-16      # from a date; --until is optional
.venv/Scripts/python warehouse/sync/sync.py                         # everything new since the first loaded day
.venv/Scripts/python warehouse/sync/sync.py --backfill              # the old SQLite history, once
.venv/Scripts/python warehouse/sync/sync.py --all                   # the whole bucket, a 28 GB download

# build and test the models, from warehouse/dbt
../../.venv/Scripts/dbt build

# hand the gold tables to the website, from the repo root
.venv/Scripts/python warehouse/publish.py
```

## Website

Run these from `web/`.
It reads the Parquet files that `warehouse/publish.py` writes to `warehouse/data/gold`.
Set `FF14_GOLD` to read them from another folder.

```powershell
npm install           # once
npm run dev           # http://localhost:3400
npm test
npm run type-check
npm run build
npm start             # serves the build; set PORT to change the port
```

## Dataform

Run these from `dataform/`.

```powershell
dataform compile              # free syntax and reference check
dataform run                  # full silver + gold
dataform run --tags gold      # gold marts only, against existing silver
dataform run --full-refresh   # rebuild all history
```

Use the gold-only run after gold-only edits.
It skips the expensive silver rebuild and the silver freshness assertion.

## Run a Cloud Run job

```powershell
gcloud run jobs execute ff14-pf-scraper --region=us-central1
gcloud run jobs execute ff14-pf-loader --region=us-central1
gcloud run jobs execute ff14-pf-duty-extractor --region=us-central1
gcloud run jobs execute ff14-pf-dataform-runner --region=us-central1
```

## Build and push an image

Log Docker in once with `gcloud auth configure-docker us-central1-docker.pkg.dev`.

| Image | Build folder |
|---|---|
| `scraper` | `services/scraper` |
| `loader` | `services/loader` |
| `duty-extractor` | `services/duty_extractor` |
| `dataform-runner` | `dataform` |

```powershell
$repo = "us-central1-docker.pkg.dev/ff14-pf-data/ff14-pf-scraper"
docker build -t "$repo/scraper:latest" services/scraper
docker push "$repo/scraper:latest"
```

## Infrastructure

Read the plan for any replace or destroy before applying.

```powershell
terraform -chdir=terraform plan
terraform -chdir=terraform apply
```

## Dashboard

```powershell
pip install -r services/dashboard/requirements.txt
streamlit run services/dashboard/streamlit_app.py
```
