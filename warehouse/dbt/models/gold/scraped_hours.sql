-- hours with at least one scrape, so an empty hour can be told apart from a missed one
SELECT date_trunc('hour', scraped_at) AS hour, count(DISTINCT scraped_at) AS scrapes
FROM {{ ref('fct_listings') }}
GROUP BY 1
ORDER BY 1
