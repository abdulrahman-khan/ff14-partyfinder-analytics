WITH files AS (
  SELECT * FROM {{ source('bronze', 'file_loads') }}
  WHERE file_name LIKE 'raw/%' AND status = 'completed'
    AND file_name NOT IN (SELECT file_name FROM {{ ref('duplicate_scrapes') }})
),

span AS (SELECT min(scraped_at) AS first_scrape, max(scraped_at) AS last_scrape FROM files),

days AS (
  SELECT unnest(generate_series(first_scrape::DATE, last_scrape::DATE, INTERVAL 1 DAY))::DATE AS day, first_scrape, last_scrape
  FROM span
),

received AS (
  SELECT scraped_at::DATE AS day, count(*) AS scrapes, sum(row_count) AS rows_scraped, sum(size_bytes) AS raw_bytes
  FROM files GROUP BY 1
),

failures AS (
  SELECT failed_at::DATE AS day, count(*) AS failed_attempts
  FROM {{ source('bronze', 'dead_letters') }} GROUP BY 1
),

listings AS (
  SELECT scraped_at::DATE AS day, count(DISTINCT listing_id) AS distinct_listings
  FROM {{ ref('fct_listings') }} GROUP BY 1
),

daily AS (
  SELECT
    d.day,
    -- one scrape every 15 minutes; the first and last days are partial
    1 + date_diff(
      'minute',
      time_bucket(INTERVAL 15 MINUTE, greatest(d.day::TIMESTAMP, d.first_scrape)),
      time_bucket(INTERVAL 15 MINUTE, least(d.day + INTERVAL 1435 MINUTE, d.last_scrape))
    ) // 15 AS scrapes_expected,
    coalesce(r.scrapes, 0) AS scrapes_received,
    coalesce(f.failed_attempts, 0) AS failed_attempts,
    coalesce(r.rows_scraped, 0)::BIGINT AS rows_scraped,
    coalesce(l.distinct_listings, 0) AS distinct_listings,
    round(coalesce(r.raw_bytes, 0) / 1e6, 1) AS raw_mb
  FROM days d
  LEFT JOIN received r USING (day)
  LEFT JOIN failures f USING (day)
  LEFT JOIN listings l USING (day)
)

SELECT
  *,
  greatest(scrapes_expected - scrapes_received, 0) AS scrapes_missed,
  sum(rows_scraped) OVER (ORDER BY day)::BIGINT AS total_rows_scraped,
  round(sum(raw_mb) OVER (ORDER BY day) / 1000, 2) AS total_raw_gb
FROM daily
