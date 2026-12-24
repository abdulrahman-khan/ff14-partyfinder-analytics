WITH raw AS (
  SELECT
    *,
    {{ relative_minutes('updated_at') }} AS updated_min_ago,
    {{ relative_minutes('expires_in') }} AS expires_in_min
  FROM {{ source('bronze', 'raw_listings') }}
  WHERE listing_id IS NOT NULL AND duty IS NOT NULL
    AND source_file NOT IN (SELECT file_name FROM {{ ref('duplicate_scrapes') }})
),

-- the site can show one player's listing several times in a scrape; the freshest copy is the real one
freshest AS (
  SELECT * EXCLUDE (slot_details),
    from_json(slot_details, '[{"roles":["VARCHAR"],"jobs":"VARCHAR","filled":"BOOLEAN"}]') AS slots,
    lower(description) AS tags
  FROM raw
  QUALIFY row_number() OVER (
    PARTITION BY listing_id, scraped_at
    ORDER BY updated_min_ago NULLS LAST, expires_in_min DESC NULLS LAST, slots_filled DESC, world, slot_details
  ) = 1
)

SELECT
  f.listing_id,
  f.scraped_at,
  md5(f.duty) AS duty_key,
  md5(pf.world) AS pf_world_key,
  md5(home.world) AS creator_world_key,
  {{ player_hash('f.creator', 'f.creator_server') }} AS player_hash,
  {{ player_initials('f.creator') }} AS creator_initials,
  pf.datacenter AS pf_datacenter,
  pf.region AS pf_region,
  home.datacenter AS creator_datacenter,
  home.region AS creator_region,
  -- NULL when either world is unknown
  (pf.datacenter <> home.datacenter)::INTEGER AS is_traveller,
  (pf.region <> home.region)::INTEGER AS is_voyager,
  (lower(trim(f.category)) = 'cross')::INTEGER AS is_cross,

  coalesce(contains(tags, '[loot]'), FALSE)::INTEGER AS is_loot,
  coalesce(contains(tags, '[practice]'), FALSE)::INTEGER AS is_practice,
  coalesce(contains(tags, '[clear]'), FALSE)::INTEGER AS is_clear,
  coalesce(contains(tags, '[one player per job]'), FALSE)::INTEGER AS is_one_per_job,
  coalesce(contains(tags, '[duty complete (weekly reward unclaimed)]'), FALSE)::INTEGER AS is_weekly_unclaimed,
  coalesce(contains(tags, '[duty completion]'), FALSE)::INTEGER AS is_duty_completion,
  coalesce(contains(tags, '[duty complete]'), FALSE)::INTEGER AS is_duty_complete,
  coalesce(contains(tags, '[duty incomplete]'), FALSE)::INTEGER AS is_duty_incomplete,

  f.min_ilvl,
  f.slots_filled,
  f.slots_total,
  len(list_filter(slots, lambda s: NOT s.filled AND list_contains(s.roles, 'tank'))) AS open_tank_slots,
  len(list_filter(slots, lambda s: NOT s.filled AND list_contains(s.roles, 'healer'))) AS open_healer_slots,
  len(list_filter(slots, lambda s: NOT s.filled AND list_contains(s.roles, 'dps'))) AS open_dps_slots,
  [s.jobs FOR s IN slots IF s.filled] AS jobs,
  f.updated_min_ago,
  f.expires_in_min
FROM freshest f
LEFT JOIN {{ ref('dim_worlds') }} pf ON lower(pf.world) = lower(trim(f.world))
LEFT JOIN {{ ref('dim_worlds') }} home ON lower(home.world) = lower(trim(f.creator_server))
