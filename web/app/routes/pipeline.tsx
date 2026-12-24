import { Card } from "~/components/Card";
import { TrendChart } from "~/components/TrendChart";
import { compact } from "~/lib/format";
import { gold } from "~/lib/gold.server";
import { weekLabel } from "~/lib/time";
import type { Route } from "./+types/pipeline";

export const meta: Route.MetaFunction = () => [{ title: "Pipeline - Party Finder Stats" }];

type Day = { day: string; rows: number; received: number; expected: number };
type Totals = { raw_bytes: number; listings: number; parties: number; first: string; last: string };

export async function loader() {
  const [days, [totals]] = await Promise.all([
    gold<Day>("SELECT day::VARCHAR AS day, rows_scraped::INTEGER AS rows, scrapes_received::INTEGER AS received, scrapes_expected::INTEGER AS expected FROM {mart_scrape_health} ORDER BY day"),
    gold<Totals>("SELECT raw_bytes::DOUBLE AS raw_bytes, clean_rows::DOUBLE AS listings, parties::DOUBLE AS parties, first_scrape::DATE::VARCHAR AS first, last_scrape::DATE::VARCHAR AS last FROM {pipeline_totals}"),
  ]);
  return { days, totals };
}

const ASSUMPTIONS = [
  {
    title: "Filled parties",
    text: "We can't see the exact moment a party fills. If a party was one player short, such as 7 of 8, and a later scrape no longer has it, we count it as filled.",
  },
  {
    title: "Closed parties",
    text: "xivpf.com can keep showing a party for up to an hour after it closes. We remove repeated listings and treat a party's last update as the time it stopped recruiting.",
  },
  {
    title: "Region-wide Party Finder",
    text: "Final Fantasy XIV opened Party Finder to whole regions on October 13, 2026 in Japan and November 10, 2026 in North America and Europe. We now group parties by region to match. Far fewer players now travel to another data center to post, so compare single data centers across those dates with care.",
  },
];

export default function Pipeline({ loaderData: { days, totals } }: Route.ComponentProps) {
  const received = days.reduce((n, day) => n + Math.min(day.received, day.expected), 0);
  const expected = days.reduce((n, day) => n + day.expected, 0);
  const stats = [
    { name: "Party listings scraped", value: `${(totals.listings / 1e6).toFixed(1)} million` },
    { name: "Individual parties", value: `${(totals.parties / 1e6).toFixed(1)} million` },
    { name: "Storage used", value: `${(totals.raw_bytes / 1e9).toFixed(1)} GB` },
    { name: "Scrapes completed", value: `${((100 * received) / expected).toFixed(1)}%` },
  ];
  return (
    <>
      <h1 className="mt-3 mb-4 flex flex-wrap items-baseline gap-x-3 text-xl font-semibold">
        Pipeline
        <span className="text-sm font-normal text-soft">{`${weekLabel(totals.first)} to ${weekLabel(totals.last)}`}</span>
      </h1>
      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((stat) => (
          <section key={stat.name} className="rounded-xl bg-card p-4 sm:p-5">
            <h2 className="text-sm text-soft">{stat.name}</h2>
            <p className="mt-3 text-2xl font-semibold whitespace-nowrap sm:text-3xl">{stat.value}</p>
          </section>
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-12">
        <Card title="Number of rows scraped per day" className="lg:col-span-7">
          <TrendChart rows={days.slice(1, -1)} x="day" series={[{ key: "rows", name: "Rows", color: "var(--color-gold)" }]} format={compact} />
        </Card>
        <Card title="Assumptions" className="lg:col-span-5">
          <dl className="space-y-4 text-sm">
            {ASSUMPTIONS.map((item) => (
              <div key={item.title}>
                <dt className="font-medium">{item.title}</dt>
                <dd className="mt-1 leading-relaxed text-soft">{item.text}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
    </>
  );
}
