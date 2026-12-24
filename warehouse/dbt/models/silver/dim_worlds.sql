SELECT
  md5(world) AS world_key,
  world,
  datacenter,
  region
FROM {{ ref('worlds') }}
