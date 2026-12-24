WITH flagged AS (
  SELECT
    *,
    coalesce(
      date_sub('minute', lag(scraped_at) OVER (PARTITION BY listing_id ORDER BY scraped_at), scraped_at)
        > {{ var('session_gap_min') }},
      FALSE
    ) AS is_new_session
  FROM {{ ref('fct_listings') }}
),

numbered AS (
  SELECT
    *,
    count(*) FILTER (is_new_session) OVER (PARTITION BY listing_id ORDER BY scraped_at) AS session_no
  FROM flagged
),

sessions AS (
  SELECT
    listing_id,
    min(scraped_at) AS session_start,
    max(scraped_at) AS last_seen,
    date_sub('minute', min(scraped_at), max(scraped_at)) AS observed_lifetime_min,
    count(*) AS n_snapshots,

    -- where it was first posted
    arg_min(duty_key, scraped_at) AS duty_key,
    arg_min(pf_world_key, scraped_at) AS pf_world_key,
    arg_min(creator_world_key, scraped_at) AS creator_world_key,
    arg_min(pf_datacenter, scraped_at) AS pf_datacenter,
    arg_min(pf_region, scraped_at) AS pf_region,
    arg_min(is_traveller, scraped_at) AS is_traveller,
    arg_min(is_voyager, scraped_at) AS is_voyager,
    max(is_cross) AS is_cross,

    max(is_loot) AS is_loot,
    max(is_practice) AS is_practice,
    max(is_clear) AS is_clear,
    max(is_one_per_job) AS is_one_per_job,
    max(is_weekly_unclaimed) AS is_weekly_unclaimed,
    max(is_duty_completion) AS is_duty_completion,
    max(is_duty_complete) AS is_duty_complete,
    max(is_duty_incomplete) AS is_duty_incomplete,

    max(min_ilvl) AS min_ilvl,
    max(slots_total) AS slots_total,
    arg_min(slots_filled, scraped_at) AS initial_slots_filled,
    max(slots_filled) AS max_slots_filled,
    arg_max(slots_filled, scraped_at) AS last_slots_filled,
    arg_max(jobs, scraped_at) AS last_jobs,
    -- the site keeps closed parties up until their one-hour timer ends, so the last real update is
    -- when we last know the party was recruiting; 45 minutes and up is only shown as "an hour ago"
    coalesce(
      max(scraped_at - to_minutes(updated_min_ago)) FILTER (updated_min_ago < 60),
      min(scraped_at)
    ) AS last_updated_at,
    avg(open_tank_slots) AS avg_open_tank,
    avg(open_healer_slots) AS avg_open_healer,
    avg(open_dps_slots) AS avg_open_dps
  FROM numbered
  GROUP BY listing_id, session_no
),

resolved AS (
  SELECT
    *,
    CASE
      WHEN slots_total > 8 THEN 'multiparty'
      WHEN n_snapshots = 1 THEN 'flash'
      WHEN last_seen >= (SELECT max(scraped_at) FROM {{ ref('fct_listings') }})
        - INTERVAL {{ var('session_gap_min') }} MINUTE THEN 'live'
      -- a full party is delisted at once, so it is never scraped: one short, then gone, means filled
      WHEN last_slots_filled >= slots_total - 1 THEN 'filled'
      ELSE 'expired_partial'
    END AS outcome
  FROM sessions
)

SELECT
  md5(s.listing_id || '|' || s.session_start::VARCHAR) AS lifecycle_key,
  s.*,
  greatest(date_sub('minute', s.session_start, s.last_updated_at), 0) AS minutes_recruiting,
  CASE WHEN s.outcome = 'filled' THEN minutes_recruiting END AS time_to_full_min,
  CASE
    WHEN avg_open_tank > 0 AND avg_open_tank >= avg_open_healer AND avg_open_tank >= avg_open_dps THEN 'tank'
    WHEN avg_open_healer > 0 AND avg_open_healer >= avg_open_dps THEN 'healer'
    WHEN avg_open_dps > 0 THEN 'dps'
    ELSE 'none'
  END AS bottleneck_role,

  d.duty,
  d.content_category,
  d.is_high_end,
  s.session_start::DATE AS first_seen_date,
  {{ reset_week('s.session_start') }} AS reset_week,
  dayofweek(s.session_start) + 1 AS post_weekday,
  dayname(s.session_start) AS day_name,
  dayofweek(s.session_start) IN (0, 6) AS is_weekend,
  hour(s.session_start) AS post_hour
FROM resolved s
JOIN {{ ref('dim_duties') }} d USING (duty_key)
