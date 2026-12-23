SELECT
  l.pf_region, l.pf_datacenter, l.duty, l.content_category, l.reset_week,
  count(*) AS sessions,
  round(avg(l.min_ilvl), 0) AS avg_ilvl,
  min(l.min_ilvl) AS min_ilvl,
  quantile_disc(l.min_ilvl, 0.5) AS p50_ilvl,
  quantile_disc(l.min_ilvl, 0.9) AS p90_ilvl,
  {{ fill_columns() }}
FROM {{ ref('fct_listing_lifecycle') }} l
WHERE l.pf_region IS NOT NULL AND l.min_ilvl IS NOT NULL AND l.slots_total <= 8
GROUP BY l.pf_region, l.pf_datacenter, l.duty, l.content_category, l.reset_week
