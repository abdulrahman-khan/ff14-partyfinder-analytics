WITH counted AS (
  SELECT
    pf_region, pf_datacenter, reset_week,
    count(*) AS sessions,
    count(*) FILTER (is_traveller = 0) AS local,
    count(*) FILTER (is_traveller = 1 AND is_voyager = 0) AS traveller,
    count(*) FILTER (is_voyager = 1) AS voyager,
    count(*) FILTER (is_traveller IS NULL) AS unknown_home
  FROM {{ ref('fct_listing_lifecycle') }}
  WHERE pf_region IS NOT NULL
  GROUP BY ALL
)

-- shares are over sessions whose home world is known
SELECT
  *,
  {{ pct('local', 'sessions - unknown_home') }} AS local_pct,
  {{ pct('traveller', 'sessions - unknown_home') }} AS traveller_pct,
  {{ pct('voyager', 'sessions - unknown_home') }} AS voyager_pct,
  {{ pct('traveller + voyager', 'sessions - unknown_home') }} AS imported_pct
FROM counted
