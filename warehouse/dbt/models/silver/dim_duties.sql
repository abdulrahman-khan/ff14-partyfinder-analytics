WITH scraped AS (
  SELECT duty, min(scraped_at)::DATE AS first_seen_date
  FROM {{ source('bronze', 'raw_listings') }}
  WHERE duty IS NOT NULL
  GROUP BY duty
),

guessed AS (
  SELECT
    *,
    CASE
      WHEN duty ILIKE '%(savage)%' THEN 'savage'
      WHEN duty ILIKE '%(ultimate)%' THEN 'ultimate'
      WHEN duty ILIKE '%(unreal)%' THEN 'unreal'
      WHEN duty ILIKE 'the minstrel''s ballad:%' OR duty ILIKE '%(extreme)' THEN 'extreme'
      WHEN duty ILIKE '%(chaotic)%' THEN 'chaotic'
      ELSE 'other'
    END AS category_from_name
  FROM scraped
)

-- reference/duties.csv wins; a duty not listed there yet is classified by its name
SELECT
  md5(g.duty) AS duty_key,
  g.duty,
  coalesce(r.content_category, g.category_from_name) AS content_category,
  coalesce(r.is_savage, (g.category_from_name = 'savage')::INTEGER) AS is_savage,
  coalesce(r.is_ultimate, (g.category_from_name = 'ultimate')::INTEGER) AS is_ultimate,
  coalesce(r.is_unreal, (g.category_from_name = 'unreal')::INTEGER) AS is_unreal,
  coalesce(r.is_extreme, (g.category_from_name = 'extreme')::INTEGER) AS is_extreme,
  coalesce(r.is_high_end, (g.category_from_name IN ('savage', 'ultimate', 'unreal', 'extreme'))::INTEGER) AS is_high_end,
  coalesce(r.is_alliance_raid, (g.category_from_name = 'chaotic')::INTEGER) AS is_alliance_raid,
  coalesce(r.is_chaotic_alliance, (g.category_from_name = 'chaotic')::INTEGER) AS is_chaotic_alliance,
  (r.duty IS NOT NULL)::INTEGER AS is_curated,
  g.first_seen_date
FROM guessed g
LEFT JOIN {{ ref('duties') }} r ON lower(trim(r.duty)) = lower(trim(g.duty))
