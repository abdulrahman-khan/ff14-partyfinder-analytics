{% set outcomes = ['filled', 'expired_partial', 'flash', 'live', 'multiparty'] %}
SELECT
  pf_region, pf_datacenter, content_category, is_high_end,
  count(*) AS sessions
  {%- for o in outcomes %},
  count(*) FILTER (outcome = '{{ o }}') AS {{ o }},
  {{ pct("count(*) FILTER (outcome = '" ~ o ~ "')", 'count(*)') }} AS {{ o }}_pct
  {%- endfor %}
FROM {{ ref('fct_listing_lifecycle') }}
WHERE pf_region IS NOT NULL
GROUP BY ALL
