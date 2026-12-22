# Improvements

Open backlog items called out from within the codebase itself - not aspirational, just things
already flagged in a comment or doc and not yet acted on.

## 1. `description_clean` may still leak player names

The bronze→silver boundary pseudonymizes `creator`/`creator_server` into `player_hash` and
`creator_initials` (see [`architecture.md`](architecture.md)), but `description_clean` is free
text a player typed into their own listing.
It can still contain a name they wrote themselves (their own, a friend's, a static group's).
No transform strips this today - it is out of scope for the hash/initials boundary, which only
covers the structured creator fields.

Fixed in the new DuckDB warehouse, which does not carry the description past bronze.

## 2. `dim_worlds` needs a world-alias mapping

`silver.qa_unmatched_worlds` is a non-blocking monitoring view that lists `raw_listings.world`
values that fail to match `dim_worlds` on `LOWER(TRIM(world))`.
A match failure nulls `pf_world_key`/`creator_world_key`, which silently drops the listing from
every region/datacenter rollup in gold.
A consistently non-empty result means either a new world needs adding to
`reference/worlds.csv`, or a `world_aliases` mapping table is needed for cases where xivpf's
world spelling drifts from the canonical name.

## 3. Scraper schema-mismatch capture and replay

Designed spec, not yet implemented: [`excludes/schema-mismatch-backlog-spec.md`](../excludes/schema-mismatch-backlog-spec.md).
On a dead-letter write (zero listings, mid-parse exception, plus a new silent selector-drift
trigger), the scraper would snapshot the fetched HTML to `html-snapshots/`, track replays in a new
insert-only `bronze.dead_letter_replays` table, and reparse them with a
`tools/replay_dead_letters.py` script - so an xivpf.com markup change no longer loses the listings
that were live during the outage window. Per the spec's build order, smoke-test the replay path
end-to-end before wiring in the detection/capture changes.
