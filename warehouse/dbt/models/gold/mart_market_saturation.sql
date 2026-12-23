WITH win AS ({{ pattern_window() }}),

scrapes AS (
  SELECT DISTINCT scraped_at, dayofweek(scraped_at) + 1 AS weekday, dayname(scraped_at) AS day_name, hour(scraped_at) AS hour
  FROM {{ ref('fct_listings') }}, win
  WHERE scraped_at >= win.window_start_date
),

scrapes_per_bucket AS (
  SELECT weekday, hour, count(*) AS scrapes FROM scrapes GROUP BY ALL
),

open_parties AS (
  SELECT l.pf_region, l.pf_datacenter, l.duty_key, s.weekday, s.day_name, s.hour, l.scraped_at, count(*) AS parties
  FROM {{ ref('fct_listings') }} l
  JOIN scrapes s USING (scraped_at)
  WHERE l.pf_region IS NOT NULL AND l.slots_total <= 8
    AND l.updated_min_ago <= {{ var('stale_after_min') }}
  GROUP BY ALL
)

-- averages run over every scrape in the bucket, including those with no party open
SELECT
  o.pf_region, o.pf_datacenter, d.duty, d.content_category, d.is_high_end,
  o.weekday, o.day_name, o.hour,
  any_value(b.scrapes) AS scrapes,
  round(sum(o.parties) / any_value(b.scrapes), 2) AS avg_open_parties,
  max(o.parties) AS max_open_parties,
  {{ pct("any_value(b.scrapes) - count(*)", "any_value(b.scrapes)") }} AS none_open_pct,
  win.window_start_date, win.window_end_date
FROM open_parties o
JOIN scrapes_per_bucket b USING (weekday, hour)
JOIN {{ ref('dim_duties') }} d USING (duty_key)
CROSS JOIN win
GROUP BY ALL
