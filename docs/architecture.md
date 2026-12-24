# Architecture

The scraper runs on Google Cloud.
Everything after the raw files runs on one home server, `mona-omarchy`.

## Repository layout

```
ff14-pf/
├── services/scraper/      # xivpf.com HTML to JSON in Cloud Storage (Cloud Run job)
├── terraform/             # scraper, schedule, bucket, image registry, alerts, budget
├── warehouse/
│   ├── sync/              # bucket and SQLite archive to DuckDB bronze
│   ├── dbt/               # silver and gold models, macros, tests
│   ├── publish.py         # gold tables to Parquet for the website
│   └── data/              # DuckDB file and Parquet output (gitignored)
├── web/                   # React Router website
├── deploy/                # systemd units and deploy scripts for mona-omarchy
├── reference/             # worlds, duties and jobs, loaded as dbt seeds
└── tools/                 # one-off utilities
```

## What runs where

| Part | Where | When |
|---|---|---|
| Scraper | Cloud Run, `ff14-pf-scraper` | every 15 minutes |
| Sync, dbt build, publish | `ff14-sync.timer` on mona-omarchy | nightly at 04:30 |
| Website | `ff14-web.service` on mona-omarchy, `127.0.0.1:3400` | always |
| Public address | Cloudflare Tunnel `monamoe` to `ff14.monamoe.dev` | always |

The tunnel config is shared with the personal site and lives in that repo, in `deploy/cloudflared.yml`.

## Layers

**Bronze** is the raw copy.
`raw_listings` has one row per listing per scrape.
`file_loads` has one row per source file with its size, row count and status.
`dead_letters` records scrapes that failed.
Bronze is the only layer with character names.

**Silver** is cleaned and keyed.

- `fct_listings`: one row per listing per scrape, with repeats removed, tags read and slots counted.
- `fct_listing_lifecycle`: one row per party, with when it appeared, how long it recruited and how it ended.
- `dim_duties`, `dim_worlds`: lookups built from `reference/`.
- `duplicate_scrapes`: scrapes taken within five minutes of another one, which the other models skip. It is a query step, not a stored table.
- `qa_unmatched_worlds`: world names missing from the lookup.

**Gold** is what gets published. See [gold_marts.md](gold_marts.md).

Silver and gold are rebuilt in full on every run, so late files need no special handling.

## Design decisions

**The website reads Parquet, never the DuckDB file.**
DuckDB allows one writer at a time, so a live reader could block the nightly sync.
It also means the web server never opens the file with the character names.
Each file is swapped in whole, so a visitor never sees a half-written table, and a failed build leaves the last good data up.

**Filled is inferred.**
A full party leaves Party Finder at once, so a full party is never scraped.
A party that was one short when last updated, and then disappeared, counts as filled.
Some of those were cancelled, and the site says so.
Parties seen in one scrape only are `flash`, and their outcome is unknown.
Parties over eight slots are `multiparty`, because xivpf only shows one group of eight.
Fill rates leave out `flash`, `multiparty` and `live`.

**Time to fill stops at the last real update.**
xivpf keeps a closed party listed until its one-hour timer ends.
Measuring to when it vanished gave 45 minutes for every kind of content.
`minutes_recruiting` runs from first sight to the last time the listing changed, and is accurate to about 15 minutes.

**A listing id can come back.**
`listing_id` is a hash of the creator, duty and description, so reposting the same text reuses it.
A gap of more than 30 minutes between scrapes starts a new party.

**The freshest copy of a repeat wins.**
xivpf can show one post several times in a scrape after its owner reposts.
`fct_listings` keeps the most recently updated one.

**Overlapping scrapes count once.**
Two scrapers ran at once from 2026-06-21 to 2026-07-05, and a few runs were repeated on other days.
The raw files keep both copies, and silver skips the second.
Otherwise a party seen once would look like it was seen twice, which changes its outcome.

**Party Finder went region-wide partway through.**
Japan switched on 2026-10-13, and North America and Europe on 2026-11-10.
Oceania has one data center.
The site totals by region, so weeks before and after can be compared.
The dates are in the `region_wide_since` macro and in `web/app/lib/filters.ts`, and must match.

**Alliance raid parties are not all raid groups.**
Many use the 24-player chat to socialise.
Chaotic alliance raids are real recruitment.

**Names stop at bronze.**
Silver carries `player_hash` and `creator_initials`.
Neither reaches `fct_listing_lifecycle` or gold, and a dbt test fails the build if they do.

## Raw bucket

`gs://ff14-pf-data-raw` is the source of truth.
Never delete, move or overwrite its objects.
It starts on 2026-03-27.
The earlier listings exist only in `tools/xivpf.db`, which is not in git, so keep a backup.
