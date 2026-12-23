-- one row per party for the website to filter; the listing id is left out because it is built from the player's name
SELECT
  pf_region AS region,
  pf_datacenter AS datacenter,
  duty,
  content_category,
  date_trunc('hour', session_start) AS started_hour,
  reset_week,
  session_start >= {{ region_wide_since('pf_region') }} AS is_region_wide,
  outcome,
  minutes_recruiting,
  slots_total,
  last_slots_filled AS filled_slots,
  avg_open_tank AS open_tank,
  avg_open_healer AS open_healer,
  avg_open_dps AS open_dps,
  nullif(min_ilvl, 0) AS min_ilvl,
  CASE WHEN is_voyager = 1 THEN 'other region' WHEN is_traveller = 1 THEN 'other data center' WHEN is_traveller = 0 THEN 'home' END AS posted_from,
  CASE WHEN is_practice = 1 THEN 'practice' WHEN is_duty_complete = 1 THEN 'cleared' ELSE 'none' END AS intent,
  is_loot = 1 AS has_loot_rule,
  is_one_per_job = 1 AS one_per_job,
  last_jobs AS jobs
FROM {{ ref('fct_listing_lifecycle') }}
WHERE pf_region IS NOT NULL
ORDER BY region, started_hour
