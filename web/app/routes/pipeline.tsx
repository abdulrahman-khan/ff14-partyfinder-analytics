import { Card } from "~/components/Card";
import { TrendChart } from "~/components/TrendChart";
import { compact, number } from "~/lib/format";
import { gold } from "~/lib/gold.server";
import { weekLabel } from "~/lib/time";
import type { Route } from "./+types/pipeline";

export const meta: Route.MetaFunction = () => [{ title: "Pipeline - Party Finder Stats" }];

type Day = { day: string; rows: number; received: number; expected: number };
type Totals = { files: number; raw_bytes: number; raw_rows: number; clean_rows: number; parties: number; duties: number };

export async function loader() {
  const [days, [totals]] = await Promise.all([
    gold<Day>("SELECT day::VARCHAR AS day, rows_scraped::INTEGER AS rows, scrapes_received::INTEGER AS received, scrapes_expected::INTEGER AS expected FROM {mart_scrape_health} ORDER BY day"),
    gold<Totals>(`SELECT files::DOUBLE AS files, raw_bytes::DOUBLE AS raw_bytes, raw_rows::DOUBLE AS raw_rows, clean_rows::DOUBLE AS clean_rows, parties::DOUBLE AS parties, duties::DOUBLE AS duties FROM {pipeline_totals}`),
  ]);
  return { days, totals };
}

export default function Pipeline({ loaderData: { days, totals } }: Route.ComponentProps) {
  const received = days.reduce((n, day) => n + Math.min(day.received, day.expected), 0);
  const expected = days.reduce((n, day) => n + day.expected, 0);
  const stages = [
    { name: "Scrape", tool: "Python on Cloud Run", count: number(totals.files), unit: "page copies", text: `Reads the public listings every 15 minutes. ${((100 * received) / expected).toFixed(1)}% of runs worked.` },
    { name: "Store", tool: "Google Cloud Storage", count: `${(totals.raw_bytes / 1e9).toFixed(1)} GB`, unit: "of raw JSON", text: "Never edited, so everything after it can be rebuilt." },
    { name: "Load", tool: "Python and DuckDB", count: compact(totals.raw_rows), unit: "rows", text: "Reloading a file never creates duplicates." },
    { name: "Clean", tool: "dbt", count: compact(totals.clean_rows), unit: "rows", text: "Drops repeats, reads tags and slots, hashes player names." },
    { name: "Model", tool: "dbt", count: compact(totals.parties), unit: "parties", text: "Joins the copies of a party into one, then works out how it ended." },
    { name: "Serve", tool: "Parquet and React Router", count: number(totals.duties), unit: "duties", text: "This site reads exported files that hold no player data." },
  ];
  return (
    <>
      <h1 className="mt-3 mb-4 text-xl font-semibold">From a web page to this dashboard</h1>
      <div className="grid gap-3 lg:grid-cols-12">
        <ol className="grid gap-3 sm:grid-cols-2 lg:col-span-12 lg:grid-cols-6">
          {stages.map((stage) => (
            <li key={stage.name} className="rounded-xl bg-card p-4 sm:p-5">
              <h2 className="font-semibold">{stage.name}</h2>
              <p className="text-sm text-soft">{stage.tool}</p>
              <p className="mt-4 text-2xl font-semibold whitespace-nowrap">{stage.count}</p>
              <p className="text-sm text-soft">{stage.unit}</p>
              <p className="mt-4 text-sm">{stage.text}</p>
            </li>
          ))}
        </ol>
        <Card title="Rows scraped a day" note="Two scrapers ran at once from June 21 to July 5. From September 8 to 13, players farmed old dungeons." className="lg:col-span-7">
          <TrendChart rows={days.slice(1, -1)} x="day" series={[{ key: "rows", name: "Rows", color: "var(--color-gold)" }]} format={compact} />
        </Card>
        <Card title="Problems the data had" className="lg:col-span-5">
          <dl className="space-y-4 text-sm">
            <div>
              <dt className="font-medium">A full party is never seen</dt>
              <dd className="mt-1 text-soft">It leaves the list at once. One player short and then gone counts as filled.</dd>
            </div>
            <div>
              <dt className="font-medium">Closed parties stay listed for an hour</dt>
              <dd className="mt-1 text-soft">Time to fill uses the last real update. Using when a party vanished gave 45 minutes for everything.</dd>
            </div>
            <div>
              <dt className="font-medium">Party Finder went region-wide partway through</dt>
              <dd className="mt-1 text-soft">Every party keeps its data center, and totals are by region, so weeks before and after can be compared.</dd>
            </div>
          </dl>
        </Card>
      </div>
    </>
  );
}
