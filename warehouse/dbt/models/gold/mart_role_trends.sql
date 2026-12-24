SELECT
  pf_region, pf_datacenter, duty, content_category, is_high_end, reset_week,
  {{ role_columns() }}
FROM {{ ref('fct_listing_lifecycle') }}
WHERE pf_region IS NOT NULL
GROUP BY ALL
