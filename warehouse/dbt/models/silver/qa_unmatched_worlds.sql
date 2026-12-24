{{ config(materialized='view') }}

SELECT r.world, count(*) AS listings
FROM {{ source('bronze', 'raw_listings') }} r
WHERE r.world IS NOT NULL
  AND lower(trim(r.world)) NOT IN (SELECT lower(world) FROM {{ ref('dim_worlds') }})
GROUP BY r.world
