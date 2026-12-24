-- average parties open during each hour that was scraped, by where they were posted
WITH scrapes AS (
  SELECT date_trunc('hour', scraped_at) AS hour, count(DISTINCT scraped_at) AS scrapes
  FROM {{ ref('fct_listings') }}
  GROUP BY 1
),

open_parties AS (
  SELECT pf_region AS region, pf_datacenter AS datacenter, duty_key, date_trunc('hour', scraped_at) AS hour, count(*) AS parties
  FROM {{ ref('fct_listings') }}
  WHERE pf_region IS NOT NULL AND updated_min_ago <= {{ var('stale_after_min') }}
  GROUP BY ALL
)

SELECT o.region, o.datacenter, d.duty, d.content_category, o.hour, o.parties / s.scrapes AS open_parties
FROM open_parties o
JOIN scrapes s USING (hour)
JOIN {{ ref('dim_duties') }} d USING (duty_key)
ORDER BY o.region, o.hour
