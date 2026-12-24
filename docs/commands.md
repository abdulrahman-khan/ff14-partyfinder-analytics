# Commands

Run everything from the repo root in PowerShell 7, unless a section says otherwise.

## Setup and checks

```powershell
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements-dev.txt -r services/scraper/requirements.txt -r warehouse/requirements.txt
.venv/Scripts/pre-commit install

.venv/Scripts/ruff check .
.venv/Scripts/ruff format --check .
.venv/Scripts/python -m pytest
```

## Warehouse

The warehouse is `warehouse/data/ff14_pf.duckdb`, and only one program can write to it at a time.
Set `FF14_WAREHOUSE` to use another file, and `FF14_MEMORY` to change the dbt memory limit (8GB by default).

```powershell
# load raw data
.venv/Scripts/python warehouse/sync/sync.py                         # everything new since the first loaded day
.venv/Scripts/python warehouse/sync/sync.py --since 2026-12-16      # from a date; --until is optional
.venv/Scripts/python warehouse/sync/sync.py --backfill              # the SQLite archive, once
.venv/Scripts/python warehouse/sync/sync.py --all                   # the whole bucket: over 28 GB, and Google charges for the download

# build and test the models, from warehouse/dbt
../../.venv/Scripts/dbt build

# export the gold tables for the website
.venv/Scripts/python warehouse/publish.py
```

## Website

Run these from `web/`.
It reads `warehouse/data/gold`; set `FF14_GOLD` to read another folder.

```powershell
npm install           # once
npm run dev           # http://localhost:3400
npm test
npm run type-check
npm run build
npm start             # serves the build; set PORT to change the port
```

## Deploy the website and warehouse

The server is `mona-omarchy`.
Pushing `main` to the `omarchy` remote checks out the code, installs, builds and restarts the site.

```powershell
git push omarchy main
ssh mona-omarchy "systemctl --user start ff14-sync"       # run the nightly job now
```

The server needs three things that are not in this repo:

- `~/.config/ff14-pf/gcs-reader.json`, a key for the `ff14-pf-sync` service account
- `warehouse/data/ff14_pf.duckdb`, copied once from the PC
- the `ff14.monamoe.dev` rule in the personal site's `deploy/cloudflared.yml`

## Deploy the scraper

Log Docker in once with `gcloud auth configure-docker us-central1-docker.pkg.dev`.

```powershell
$image = "us-central1-docker.pkg.dev/ff14-pf-data/ff14-pf-scraper/scraper:latest"
docker build -t $image services/scraper
docker push $image
gcloud run jobs execute ff14-pf-scraper --region=us-central1      # run it once now
```

## Google Cloud infrastructure

Read the plan for any replace or destroy before applying.

```powershell
terraform -chdir=terraform plan
terraform -chdir=terraform apply
```
