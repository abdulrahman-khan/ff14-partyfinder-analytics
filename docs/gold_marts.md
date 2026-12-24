# Gold tables

`warehouse/publish.py` exports every table in the `gold` schema to Parquet for the public site.
Never add a name, player hash, listing id or description here.
Tests are in `warehouse/dbt/models/gold/schema.yml`.

## Used by the website

| Table | One row per | Used for |
|---|---|---|
| `parties` | party | almost every number on the dashboard |
| `open_parties` | data center, duty and hour | how many parties are open to join |
| `scraped_hours` | hour that was scraped | telling "no parties" from "no data" |
| `job_names` | job | job names and roles |
| `mart_scrape_health` | day | rows scraped a day and scrapes completed |
| `pipeline_totals` | one row in all | totals on the Pipeline page |

The dashboard runs SQL over `parties` for each view, so any mix of filters works without a table for each one.

### `parties`

| Column | Meaning |
|---|---|
| `region`, `datacenter` | where it was posted |
| `duty`, `content_category` | what it was for |
| `started_hour` | first seen, rounded down to the hour, in UTC |
| `reset_week` | game week, which starts Tuesday 08:00 UTC |
| `is_region_wide` | posted after Party Finder covered the whole region; empty for Oceania |
| `outcome` | `filled`, `expired_partial`, `flash`, `live` or `multiparty` |
| `minutes_recruiting` | first seen to last real update |
| `slots_total`, `filled_slots` | size, and slots taken when last seen |
| `open_tank`, `open_healer`, `open_dps` | average open slots by role |
| `min_ilvl` | item level asked for |
| `posted_from` | `home`, `other data center` or `other region` |
| `intent` | `practice`, `cleared` or `none`, from the listing tags |
| `has_loot_rule`, `one_per_job` | other tags |
| `jobs` | jobs in the party when last seen |

What each `outcome` means, and why filled is an estimate, is in [architecture.md](architecture.md#design-decisions).

## Not used by the website

These came from the BigQuery version.
They still build and are tested, and can be dropped once nobody queries them.

| Table | One row per |
|---|---|
| `mart_time_to_fill` | duty, data center, weekday and hour, last 8 weeks |
| `mart_role_demand` | duty, data center and hour, last 8 weeks |
| `mart_activity_heatmap` | data center, weekday and hour, last 8 weeks |
| `mart_market_saturation` | duty, data center, weekday and hour, last 8 weeks |
| `mart_duty_trends` | duty, data center and week |
| `mart_role_trends` | duty, data center and week |
| `mart_ilvl_gating` | duty, data center and week |
| `mart_listing_intent` | duty, data center, week and intent |
| `mart_listing_tags` | duty, data center and week |
| `mart_travel_demand` | data center and week |
| `mart_fill_funnel` | content category and data center |
