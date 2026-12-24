WITH win AS ({{ pattern_window() }})

SELECT
  pf_region, pf_datacenter, post_weekday, day_name, is_weekend, post_hour,
  count(*) AS listings_posted,
  round(avg(minutes_recruiting), 1) AS avg_minutes_recruiting,
  {{ fill_columns() }},
  window_start_date, window_end_date
FROM {{ ref('fct_listing_lifecycle') }}
CROSS JOIN win
WHERE pf_region IS NOT NULL AND first_seen_date >= win.window_start_date
GROUP BY ALL
