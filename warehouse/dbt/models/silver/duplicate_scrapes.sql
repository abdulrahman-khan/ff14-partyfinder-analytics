{{ config(materialized='ephemeral') }}
-- scrapes that landed just after another one, such as two scrapers running at once (June 21 to July 5, 2026)
SELECT file_name, scraped_at
FROM {{ source('bronze', 'file_loads') }}
WHERE file_name LIKE 'raw/%' AND status = 'completed'
QUALIFY scraped_at - lag(scraped_at) OVER (ORDER BY scraped_at, file_name)
  < INTERVAL {{ var('duplicate_scrape_min') }} MINUTE
