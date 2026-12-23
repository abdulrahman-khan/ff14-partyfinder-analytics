SELECT job, job_name, role FROM {{ ref('jobs') }}
