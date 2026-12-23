{% set tags = ['loot', 'clear', 'one_per_job', 'weekly_unclaimed', 'duty_completion', 'duty_incomplete'] %}
SELECT
  pf_region, pf_datacenter, content_category, duty, reset_week,
  count(*) AS sessions
  {%- for t in tags %},
  sum(is_{{ t }}) AS {{ t }}_sessions,
  {{ pct('sum(is_' ~ t ~ ')', 'count(*)') }} AS {{ t }}_pct
  {%- endfor %}
FROM {{ ref('fct_listing_lifecycle') }}
WHERE pf_region IS NOT NULL
GROUP BY ALL
