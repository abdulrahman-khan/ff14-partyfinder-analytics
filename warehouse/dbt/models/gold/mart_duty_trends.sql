WITH weekly AS (
  SELECT
    pf_region, pf_datacenter, duty, content_category, is_high_end, reset_week,
    count(*) AS listings,
    {{ fill_columns() }},
    quantile_disc(time_to_full_min, 0.9) AS p90_time_to_fill_min
  FROM {{ ref('fct_listing_lifecycle') }}
  WHERE pf_region IS NOT NULL
  GROUP BY ALL
),

compared AS (
  SELECT
    *,
    lag(listings) OVER duty_weeks AS listings_prev_week,
    avg(listings) OVER prior_4 AS prior_avg,
    stddev(listings) OVER prior_4 AS prior_stddev,
    count(*) OVER prior_4 AS rolling_weeks_available,
    rank() OVER (PARTITION BY pf_datacenter, reset_week ORDER BY listings DESC) AS rank_in_dc_week
  FROM weekly
  WINDOW
    duty_weeks AS (PARTITION BY pf_datacenter, duty ORDER BY reset_week),
    prior_4 AS (PARTITION BY pf_datacenter, duty ORDER BY reset_week ROWS BETWEEN 4 PRECEDING AND 1 PRECEDING)
)

SELECT
  * EXCLUDE (prior_avg, prior_stddev),
  listings - listings_prev_week AS wow_delta,
  {{ pct('listings - listings_prev_week', 'listings_prev_week') }} AS wow_pct_change,
  round(prior_avg, 1) AS rolling_avg_listings_4wk,
  round((listings - prior_avg) / nullif(prior_stddev, 0), 2) AS listings_zscore,
  coalesce(rolling_weeks_available >= 3 AND abs(listings_zscore) >= 2, FALSE) AS is_volume_anomaly
FROM compared
