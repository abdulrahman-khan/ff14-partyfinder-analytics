# Improvements

Open backlog items called out from within the codebase itself - not aspirational, just things
already flagged in a comment or doc and not yet acted on.

## 1. World names that do not match

`silver.qa_unmatched_worlds` lists world names that are not in `reference/worlds.csv`.
Those listings drop out of every region and data center total.
It was empty for the full history on 2026-12-22.
If it fills up, add the world to the CSV, or add a list of alternate spellings if xivpf writes the name differently.

## 2. No alert when the nightly sync fails

The site stays up with older data, so nobody is told.
An `OnFailure=` unit on `ff14-sync.service` that sends a message would fix it.

## 3. Scraper schema-mismatch capture and replay

Designed spec, not yet implemented: [`excludes/schema-mismatch-backlog-spec.md`](../excludes/schema-mismatch-backlog-spec.md).
On a dead-letter write (zero listings, mid-parse exception, plus a new silent selector-drift
trigger), the scraper would snapshot the fetched HTML to `html-snapshots/`, track replays in a new
`bronze.dead_letter_replays` table, and reparse them with a
`tools/replay_dead_letters.py` script - so an xivpf.com markup change no longer loses the listings
that were live during the outage window. Per the spec's build order, smoke-test the replay path
end-to-end before wiring in the detection/capture changes.
