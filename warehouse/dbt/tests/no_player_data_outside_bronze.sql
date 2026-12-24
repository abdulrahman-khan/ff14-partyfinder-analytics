-- depends_on: {{ ref('fct_listing_lifecycle') }}
-- depends_on: {{ ref('mart_scrape_health') }}
-- depends_on: {{ ref('mart_activity_heatmap') }}
-- depends_on: {{ ref('mart_duty_trends') }}
-- depends_on: {{ ref('mart_fill_funnel') }}
-- depends_on: {{ ref('mart_ilvl_gating') }}
-- depends_on: {{ ref('mart_listing_intent') }}
-- depends_on: {{ ref('mart_listing_tags') }}
-- depends_on: {{ ref('mart_market_saturation') }}
-- depends_on: {{ ref('mart_role_demand') }}
-- depends_on: {{ ref('mart_role_trends') }}
-- depends_on: {{ ref('mart_time_to_fill') }}
-- depends_on: {{ ref('mart_travel_demand') }}
-- depends_on: {{ ref('open_parties') }}
-- depends_on: {{ ref('parties') }}
-- depends_on: {{ ref('pipeline_totals') }}
-- depends_on: {{ ref('scraped_hours') }}
-- names and free text stay in bronze; hashes and initials stop at silver.fct_listings
SELECT table_schema, table_name, column_name
FROM information_schema.columns
WHERE (table_schema = 'gold' OR (table_schema = 'silver' AND table_name <> 'fct_listings'))
  AND regexp_matches(column_name, '^creator$|creator_name|creator_server|initials|player|description|source_file|file_name|^error$')
   OR (table_schema = 'silver' AND column_name IN ('creator', 'creator_server', 'description'))
