SELECT
  (SELECT count(*) FROM {{ source('bronze', 'file_loads') }} WHERE status = 'completed') AS files,
  (SELECT count(*) FROM {{ source('bronze', 'dead_letters') }}) AS failed_scrapes,
  (SELECT sum(size_bytes) FROM {{ source('bronze', 'file_loads') }}) AS raw_bytes,
  (SELECT count(*) FROM {{ source('bronze', 'raw_listings') }}) AS raw_rows,
  (SELECT count(*) FROM {{ ref('fct_listings') }}) AS clean_rows,
  (SELECT count(*) FROM {{ ref('fct_listing_lifecycle') }}) AS parties,
  (SELECT count(*) FROM {{ ref('dim_duties') }}) AS duties,
  (SELECT min(scraped_at) FROM {{ ref('fct_listings') }}) AS first_scrape,
  (SELECT max(scraped_at) FROM {{ ref('fct_listings') }}) AS last_scrape
