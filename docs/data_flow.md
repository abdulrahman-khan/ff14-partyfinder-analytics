# Data flow

How one party goes from xivpf.com to the website.

```mermaid
flowchart TD
    subgraph google[Google Cloud]
        scheduler[Cloud Scheduler<br/>every 15 min] --> scraper[Scraper]
        scraper --> bucket[(raw/YYYY/MM/DD/HHMMSS.json)]
        scraper -.->|failed scrape| dead[(dead-letter/)]
    end
    subgraph server[mona-omarchy]
        archive[(xivpf.db<br/>Feb to Mar 2026)] --> sync[sync.py]
        subgraph bronze[Bronze, holds names]
            raw[(raw_listings)]
            loads[(file_loads)]
            letters[(dead_letters)]
        end
        sync --> raw & loads & letters
        seeds[reference/*.csv] --> dims[(dim_duties<br/>dim_worlds)]
        raw -->|drop repeats, hash names,<br/>read tags and slots| listings[(fct_listings)]
        dims --> listings
        listings -->|join scrapes into parties,<br/>work out the outcome| lifecycle[(fct_listing_lifecycle)]
        dims --> lifecycle
        lifecycle --> gold[(gold)]
        loads & letters --> gold
        gold -->|publish.py| parquet[Parquet files]
        parquet --> web[Website]
    end
    bucket --> sync
    dead --> sync
    web --> tunnel[Cloudflare Tunnel] --> visitor[ff14.monamoe.dev]
```

## Example

1. A player posts a Savage party at 20:03 with three of eight slots taken.
2. The scrapes at 20:15, 20:30 and 20:45 each save it, with four, six and seven slots taken.
3. The 21:00 scrape no longer has it.
4. Bronze holds three rows, and so does `fct_listings`.
5. `fct_listing_lifecycle` holds one: last seen one short, then gone, so `filled`.
6. `gold.parties` holds the same party without the listing id or any player data.
