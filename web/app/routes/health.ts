import { gold } from "~/lib/gold.server";

const MAX_AGE_HOURS = 28; // a day between nightly updates, plus four hours

/** Google checks this address and sends an email when it stops returning 200. */
export async function loader() {
  const [{ last }] = await gold<{ last: number }>("SELECT epoch_ms(last_scrape)::DOUBLE AS last FROM {pipeline_totals}");
  const fresh = Date.now() - last < MAX_AGE_HOURS * 3_600_000;
  return Response.json(
    { status: fresh ? "ok" : "stale", last_scrape: new Date(last).toISOString() },
    { status: fresh ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
