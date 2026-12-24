# Reference data

Lookups that change rarely.
dbt loads them as seeds on every `dbt build`, so editing a CSV is the whole change.

| File | Holds | Edit it when |
|---|---|---|
| `worlds.csv` | world, data center and region | Square Enix adds or moves a world |
| `duties.csv` | content category and difficulty flags per duty | a new fight comes out, or one is in the wrong category |
| `jobs.csv` | job names and roles | a new job comes out |

A duty that is not in `duties.csv` still appears.
Its category is guessed from the end of its name, such as "(Savage)", and `is_curated` is 0 in `dim_duties`.

A world that is not in `worlds.csv` drops out of the site.
Check `silver.qa_unmatched_worlds` after a patch that adds worlds.
