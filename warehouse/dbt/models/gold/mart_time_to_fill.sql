WITH win AS ({{ pattern_window() }})

SELECT
  pf_region, pf_datacenter, duty, content_category, is_high_end,
  post_weekday, day_name, is_weekend, post_hour,
  count(*) AS sessions,
  {{ fill_columns() }},
  quantile_disc(time_to_full_min, 0.9) AS p90_time_to_fill_min,
  round(avg(time_to_full_min), 1) AS avg_time_to_fill_min,
  count(*) FILTER (time_to_full_min < 15) AS ttf_lt_15,
  count(*) FILTER (time_to_full_min BETWEEN 15 AND 29) AS ttf_15_30,
  count(*) FILTER (time_to_full_min BETWEEN 30 AND 59) AS ttf_30_60,
  count(*) FILTER (time_to_full_min BETWEEN 60 AND 119) AS ttf_60_120,
  count(*) FILTER (time_to_full_min >= 120) AS ttf_gt_120,
  {{ pct("count(*) FILTER (outcome IN ('live', 'flash'))", 'count(*)') }} AS censored_pct,
  window_start_date, window_end_date
FROM {{ ref('fct_listing_lifecycle') }}
CROSS JOIN win
WHERE pf_region IS NOT NULL AND first_seen_date >= win.window_start_date
GROUP BY ALL
