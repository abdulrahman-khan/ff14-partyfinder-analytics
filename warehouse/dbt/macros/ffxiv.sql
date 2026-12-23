{# Tuesday that opens the FFXIV reset week (08:00 UTC) containing a naive-UTC timestamp. #}
{% macro reset_week(ts) -%}
  (date_trunc('week', {{ ts }} - INTERVAL 32 HOUR) + INTERVAL 1 DAY)::DATE
{%- endmacro %}

{% macro player_hash(creator, server) -%}
  CASE WHEN {{ creator }} IS NOT NULL
    THEN md5(lower(trim({{ creator }})) || '|' || lower(trim(coalesce({{ server }}, ''))))
  END
{%- endmacro %}

{% macro player_initials(creator) -%}
  array_to_string([upper(left(p, 1)) || '.' FOR p IN string_split(trim({{ creator }}), ' ') IF p <> ''], ' ')
{%- endmacro %}

{# "now", "a minute ago", "in 20 minutes", "2 hours ago" -> minutes #}
{% macro relative_minutes(text) -%}
  CASE
    WHEN {{ text }} = 'now' OR {{ text }} LIKE '%second%' THEN 0
    ELSE coalesce(try_cast(regexp_extract({{ text }}, '\d+') AS INTEGER), 1)
      * CASE
          WHEN {{ text }} LIKE '%minute%' THEN 1
          WHEN {{ text }} LIKE '%hour%' THEN 60
          WHEN {{ text }} LIKE '%day%' THEN 1440
        END
  END
{%- endmacro %}

{# Pattern marts use recent weeks only, counted back from the newest data and not from today. #}
{% macro pattern_window() -%}
  SELECT
    max(first_seen_date) AS window_end_date,
    (max(first_seen_date) - INTERVAL {{ var('pattern_window_weeks') }} WEEK)::DATE AS window_start_date
  FROM {{ ref('fct_listing_lifecycle') }}
{%- endmacro %}

{% macro pct(numerator, denominator) -%}
  round(100.0 * ({{ numerator }}) / nullif({{ denominator }}, 0), 1)
{%- endmacro %}

{# Fill metrics over sessions. Resolved = filled + expired_partial. #}
{% macro fill_columns() -%}
  count(*) FILTER (outcome IN ('filled', 'expired_partial')) AS sessions_resolved,
  count(*) FILTER (outcome = 'filled') AS sessions_filled,
  {{ pct("count(*) FILTER (outcome = 'filled')", "count(*) FILTER (outcome IN ('filled', 'expired_partial'))") }} AS fill_rate_pct,
  quantile_disc(time_to_full_min, 0.5) AS median_time_to_fill_min
{%- endmacro %}

{% macro role_columns() -%}
  count(*) AS sessions,
  round(avg(avg_open_tank), 2) AS avg_open_tank,
  round(avg(avg_open_healer), 2) AS avg_open_healer,
  round(avg(avg_open_dps), 2) AS avg_open_dps,
  {%- set total = 'sum(avg_open_tank + avg_open_healer + avg_open_dps)' %}
  {{ pct('sum(avg_open_tank)', total) }} AS open_tank_share_pct,
  {{ pct('sum(avg_open_healer)', total) }} AS open_healer_share_pct,
  {{ pct('sum(avg_open_dps)', total) }} AS open_dps_share_pct,
  count(*) FILTER (bottleneck_role = 'tank') AS bottleneck_tank,
  count(*) FILTER (bottleneck_role = 'healer') AS bottleneck_healer,
  count(*) FILTER (bottleneck_role = 'dps') AS bottleneck_dps,
  CASE greatest(bottleneck_tank, bottleneck_healer, bottleneck_dps)
    WHEN 0 THEN 'none'
    WHEN bottleneck_tank THEN 'tank'
    WHEN bottleneck_healer THEN 'healer'
    ELSE 'dps'
  END AS most_common_bottleneck
{%- endmacro %}

{# Party Finder listed one data center at a time until patches 7.57 (JP) and 7.58 (NA, EU) made it region-wide.
   Oceania has a single data center, so nothing changed there. #}
{% macro region_wide_since(region) -%}
  CASE {{ region }} WHEN 'JP' THEN DATE '2026-10-13' WHEN 'NA' THEN DATE '2026-11-10' WHEN 'EU' THEN DATE '2026-11-10' END
{%- endmacro %}
