SELECT
  pf_region, pf_datacenter, content_category, duty, reset_week,
  CASE
    WHEN is_practice = 1 THEN 'practice'
    WHEN is_duty_complete = 1 THEN 'reclear_farm'
    ELSE 'blind_prog'
  END AS intent,
  count(*) AS sessions,
  {{ fill_columns() }}
FROM {{ ref('fct_listing_lifecycle') }}
WHERE pf_region IS NOT NULL AND is_high_end = 1 AND outcome NOT IN ('flash', 'multiparty')
GROUP BY ALL
