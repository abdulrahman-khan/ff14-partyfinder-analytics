import { useState } from "react";
import { Link, useNavigation } from "react-router";
import { Bars } from "~/components/Bars";
import { Card, Change, Sparkline, Tabs } from "~/components/Card";
import { FightTable } from "~/components/FightTable";
import { FilterBar, useFilter } from "~/components/FilterBar";
import { TrendChart, type Series } from "~/components/TrendChart";
import { WeekHeatmap, type HeatCell } from "~/components/WeekHeatmap";
import { bestTimesToJoin, bestTimesToPost, steadyRates } from "~/lib/best-time";
import { loadDashboard, type Dashboard, type Job } from "~/lib/dashboard.server";
import { CONTENT, INTENTS, readFilters, REGION_WIDE_SINCE, REGIONS } from "~/lib/filters";
import { compact, minutes, number, percent } from "~/lib/format";
import { hourLabel, toLocal, useTimeZone, utcOffset, weekLabel, WEEKDAYS, zoneName } from "~/lib/time";
import type { Route } from "./+types/dashboard";

export function loader({ request }: Route.LoaderArgs) {
  return loadDashboard(readFilters(new URL(request.url).searchParams));
}

const CENTER_COLORS = ["var(--color-c1)", "var(--color-c2)", "var(--color-c3)", "var(--color-c4)"];
const ROLE_COLOR = (role: string) =>
  role === "tank" ? "var(--color-tank)" : role === "healer" ? "var(--color-healer)" : "var(--color-dps)";

const windowLabel = (start: number) =>
  `${WEEKDAYS[Math.floor(start / 24)]}, ${hourLabel(start % 24)} to ${hourLabel((start % 24) + 3)}`;

function Kpi({ title, value, change, spark }: { title: string; value: string; change?: React.ReactNode; spark: (number | null)[] }) {
  return (
    <section className="flex min-w-0 flex-col justify-between gap-3 rounded-xl bg-card p-4 sm:p-5">
      <h2 className="text-sm text-soft">{title}</h2>
      <p className="text-2xl font-semibold whitespace-nowrap sm:text-3xl">{value}</p>
      <div className="flex min-h-8 items-end justify-between gap-3">
        <p className="text-sm">{change}</p>
        <Sparkline values={spark} className="h-8 w-20 shrink-0 sm:w-28" />
      </div>
    </section>
  );
}

function Kpis({ data }: { data: Dashboard }) {
  const { kpis, previous, weeks } = data;
  const recent = weeks.slice(-16);
  const against = (key: "fill_rate" | "minutes" | "visitors") =>
    previous && previous[key] !== null && kpis[key] !== null ? kpis[key] - previous[key] : null;
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      <Kpi title="Parties posted" value={compact(kpis.parties)} spark={recent.map((w) => w.parties)}
        change={previous && previous.parties > 0 && <Change value={(100 * (kpis.parties - previous.parties)) / previous.parties} />} />
      <Kpi title="Parties that filled" value={percent(kpis.fill_rate)} spark={recent.map((w) => w.fill_rate)} change={<Change value={against("fill_rate")} unit=" pts" />} />
      <Kpi title="Typical time to fill" value={minutes(kpis.minutes)} spark={recent.map((w) => w.minutes)} change={<Change value={against("minutes")} unit=" min" lowerIsBetter />} />
      <Kpi title="Open at the busiest hour" value={number(data.peakOpen)} spark={recent.map((w) => w.open)} />
      <div className="col-span-2 grid lg:col-span-1">
        <Kpi title="Posted by visitors" value={percent(kpis.visitors)} spark={recent.map((w) => w.visitors)}
          change={against("visitors") !== null && <span className="text-soft">{`${against("visitors")! > 0 ? "+" : ""}${against("visitors")!.toFixed(1)} pts`}</span>} />
      </div>
    </div>
  );
}

function TimesCard({ title, note, times, empty }: { title: string; note: string; times: { start: number; value: string }[]; empty: string }) {
  return (
    <Card title={title} note={times.length > 0 && note}>
      {times.length === 0 && <p className="text-sm">{empty}</p>}
      <ul className="space-y-2">
        {times.map((time) => (
          <li key={time.start} className="flex items-baseline justify-between gap-3">
            <span>{windowLabel(time.start)}</span>
            <span className="font-medium whitespace-nowrap">{time.value}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

type HeatView = "filled" | "minutes" | "posted" | "open";

function BestTimes({ data, className }: { data: Dashboard; className: string }) {
  const [view, setView] = useState<HeatView>("filled");
  const timeZone = useTimeZone();
  const rows = toLocal(data.heat, utcOffset(timeZone));
  const weeks = Math.max(data.weeksInPeriod, 1);
  const post = bestTimesToPost(rows);
  const join = bestTimesToJoin(rows);
  const averageOpen = rows.reduce((n, r) => n + r.open, 0) / Math.max(rows.length, 1);
  const views: Record<HeatView, { label: string; title: string; cells: HeatCell[]; reverse?: boolean }> = {
    filled: {
      label: "Filled", title: "Share of parties that fill, by when they were posted",
      cells: steadyRates(rows).map((r) => ({ slot: r.slot, value: r.resolved ? r.rate : null, text: percent(100 * r.rate), detail: r.resolved ? `${number(r.filled)} of ${number(r.resolved)} parties filled` : "no parties" })),
    },
    minutes: {
      label: "Time to fill", title: "Typical minutes to fill, by when they were posted", reverse: true,
      cells: rows.map((r) => ({ slot: r.slot, value: r.filled >= 5 ? r.minutes : null, text: `${r.minutes}m`, detail: r.filled >= 5 ? `half filled within ${r.minutes} minutes` : "too few filled parties" })),
    },
    posted: {
      label: "Posted", title: "New parties posted each hour",
      cells: rows.map((r) => ({ slot: r.slot, value: r.posted / weeks, text: number(r.posted / weeks), detail: `about ${number(r.posted / weeks)} parties posted` })),
    },
    open: {
      label: "Open to join", title: "Parties open at once",
      cells: rows.map((r) => ({ slot: r.slot, value: r.open, text: number(r.open), detail: `${r.open.toFixed(r.open < 10 ? 1 : 0)} parties open` })),
    },
  };
  const { title, cells, reverse } = views[view];
  const joining = view === "open" || view === "posted";
  return (
    <>
      <Card
        title={title}
        note={joining ? "Brighter means more parties" : "Brighter means a better time to post"}
        className={className}
        aside={<Tabs label="Measure" value={view} options={Object.entries(views).map(([value, v]) => ({ value: value as HeatView, label: v.label }))} onChange={setView} />}
      >
        <WeekHeatmap label={title} cells={cells} reverse={reverse} caption={`Hours are in ${zoneName(timeZone)}. White boxes mark the ${joining ? "most active" : "best fill"} times.`}
          highlight={(joining ? join : post).map((w) => w.start)} />
      </Card>
      <div className="grid gap-3 lg:col-span-4 lg:grid-rows-[auto_auto_1fr]">
        <TimesCard title="Best fill times" empty="Too few parties to tell. Try a longer period."
          note={`When parties fill most often. The average is ${percent(data.kpis.fill_rate)}.`}
          times={post.map((w) => ({ start: w.start, value: `${percent((100 * w.filled) / w.resolved)} filled` }))} />
        <TimesCard title="Most active times" empty="Rarely any parties open at any hour."
          note={`When the most parties are open. The average is ${averageOpen < 10 ? averageOpen.toFixed(1) : number(averageOpen)}.`}
          times={join.map((w) => ({ start: w.start, value: `${w.score < 10 ? w.score.toFixed(1) : number(w.score)} open` }))} />
        <Outcomes data={data} />
      </div>
    </>
  );
}

const sharedLabel = (since: string) => `${weekLabel(since)}: data centers share one list`;

type Trend = "parties" | "fill_rate" | "minutes" | "open";

function Trends({ data }: { data: Dashboard }) {
  const [view, setView] = useState<Trend>("parties");
  const { filters, weeks } = data;
  const since = REGION_WIDE_SINCE[filters.region];
  const single = (name: string): Series[] => [{ key: view, name, color: "var(--color-gold)" }];
  const content: Series[] = CONTENT.filter((c) => weeks.some((week) => week[c.value as "other"])).map((c) => ({ key: c.value, name: c.label, color: c.color }));
  const rows = weeks.map((week) => ({ ...Object.fromEntries(content.map((c) => [c.key, 0])), ...week }));
  const views: Record<Trend, { label: string; series: Series[]; format: (v: number) => string; stacked?: boolean; max?: number }> = {
    parties: { label: "Parties", series: content, format: compact, stacked: true },
    fill_rate: { label: "Filled", series: single("Filled"), format: (v) => `${Math.round(v)}%`, max: 100 },
    minutes: { label: "Time to fill", series: single("Typical minutes to fill"), format: (v) => `${Math.round(v)}m` },
    open: { label: "Open at once", series: single("Open on average"), format: (v) => (v < 10 ? v.toFixed(1) : number(v)) },
  };
  const { series, format, stacked, max } = views[view];
  return (
    <Card title="Week by week" note={`Shaded: the period you picked.${weeks[0].week < "2026-04-14" ? " The April drops are days the scraper was down." : ""}`} className="lg:col-span-8"
      aside={<Tabs label="Measure" value={view} options={Object.entries(views).map(([value, v]) => ({ value: value as Trend, label: v.label }))} onChange={setView} />}>
      <TrendChart rows={rows} series={series} format={format} stacked={stacked} max={max} from={data.start.slice(0, 10)}
        marker={since ? { at: since, label: sharedLabel(since) } : undefined} />
    </Card>
  );
}

function Outcomes({ data }: { data: Dashboard }) {
  const total = Math.max(data.kpis.parties, 1);
  const rows = [
    { key: "filled", name: "Filled", color: "var(--color-gold)" },
    { key: "expired_partial", name: "Closed before filling", color: "#8391a7" },
    { key: "flash", name: "Unknown", color: "#5a677b" },
    { key: "multiparty", name: "Over 8 players, not tracked", color: "#414c5d" },
    { key: "live", name: "Still open", color: "#2c3543" },
  ].filter((row) => (data.outcomes[row.key] ?? 0) / total >= 0.005);
  return (
    <Card title="Party outcomes" note={<>Filled is <Link to="/about#filled" className="underline underline-offset-4 hover:text-ink">an estimate</Link>. Unknown parties were gone by the next scrape, so the fill rate at the top leaves them out.</>}>
      <div className="mb-3 flex h-6 gap-[2px]">
        {rows.map((row) => (
          <div key={row.key} title={row.name} className="rounded-xs" style={{ width: `${(100 * data.outcomes[row.key]) / total}%`, background: row.color }} />
        ))}
      </div>
      <ul className="space-y-1 text-sm">
        {rows.map((row) => (
          <li key={row.key} className="flex items-center gap-2">
            <span className="size-2.5 rounded-xs" style={{ background: row.color }} />
            <span className="flex-1">{row.name}</span>
            <span>{percent((100 * data.outcomes[row.key]) / total)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function TimeToFill({ data }: { data: Dashboard }) {
  const bins = Array.from({ length: 7 }, (_, bucket) => data.minutes.find((m) => m.bucket === bucket)?.parties ?? 0);
  const filled = Math.max(bins.reduce((a, b) => a + b, 0), 1);
  const tallest = Math.max(...bins, 1);
  return (
    <Card title="How long filling takes" note="Minutes, for parties that filled" className="lg:col-span-4">
      <div className="flex min-h-40 flex-1 items-end gap-[2px]">
        {bins.map((count, i) => (
          <div key={i} className="flex h-full flex-1 flex-col justify-end text-center text-xs">
            <span>{percent((100 * count) / filled)}</span>
            <div className="mt-1 min-h-px rounded-t-xs bg-gold" style={{ height: `${(80 * count) / tallest}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-[2px] text-center text-xs text-soft">
        {["0-15", "15-30", "30-45", "45-60", "60-75", "75-90", "90+"].map((label) => (
          <span key={label} className="flex-1">{label}</span>
        ))}
      </div>
    </Card>
  );
}

const ROLE_GROUPS = [
  { name: "Tank", roles: ["tank"] },
  { name: "Healer", roles: ["healer"] },
  { name: "Melee DPS", roles: ["melee"] },
  { name: "Ranged DPS", roles: ["ranged", "caster"] },
];

function Jobs({ jobs, wide }: { jobs: Job[]; wide: boolean }) {
  const top = Math.max(...jobs.map((job) => job.share), 1);
  return (
    <Card title="Jobs in these parties" note="Share of all players, with the change from the period before" className={wide ? "lg:col-span-12" : "lg:col-span-5"}>
      <div className={`grid gap-x-8 gap-y-5 sm:grid-cols-2 ${wide ? "lg:grid-cols-4" : ""}`}>
        {ROLE_GROUPS.map((group) => (
          <div key={group.name}>
            <h3 className="mb-1.5 text-sm text-soft">{group.name}</h3>
            {jobs.filter((job) => group.roles.includes(job.role)).map((job) => (
              <div key={job.job} title={job.name} className="flex items-center gap-2 py-0.5 text-sm">
                <span className="w-9 font-medium">{job.job}</span>
                <span className="h-4 flex-1">
                  <span className="block h-full rounded-r-xs" style={{ width: `${(100 * job.share) / top}%`, background: ROLE_COLOR(job.role) }} />
                </span>
                <span className="w-11 text-right">{job.share.toFixed(1)}%</span>
                <span className="w-10 text-right text-xs text-soft">{job.change !== null && Math.abs(job.change) >= 0.1 && `${job.change > 0 ? "+" : ""}${job.change.toFixed(1)}`}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </Card>
  );
}

function Centers({ data }: { data: Dashboard }) {
  const setFilter = useFilter();
  const { filters, centers } = data;
  const since = REGION_WIDE_SINCE[filters.region];
  const color = (dc: string) => CENTER_COLORS[REGIONS.find((r) => r.value === filters.region)!.centers.indexOf(dc)];
  const total = Math.max(centers.reduce((n, c) => n + c.parties, 0), 1);
  const share = (weeks: Record<string, unknown>[], dc: string) => weeks.reduce((n, week) => n + Number(week[dc]), 0) / weeks.length;
  const before = data.centerWeeks.filter((week) => since && String(week.week) < since);
  const region = REGIONS.find((r) => r.value === filters.region)!.label;
  const changed = since && weekLabel(since);
  const columns = [
    { label: "Data center" },
    { label: "Parties", wide: true },
    ...(before.length > 0 ? [{ label: `Before ${changed}` }] : []),
    { label: "Share" },
    { label: "Filled" },
    { label: "Time to fill", wide: true },
    { label: "Visitors" },
  ];
  return (
    <Card title="Parties by data center" className="lg:col-span-7"
      note={changed ? `Before ${changed}, players only saw parties on the data center they were on. Now they see every party in ${region}.` : "Share of the region's parties, by where they were posted"}>
      <TrendChart rows={data.centerWeeks} height="h-56" format={(v) => `${Math.round(v)}%`}
        series={centers.map((c) => ({ key: c.dc, name: c.dc, color: color(c.dc) }))}
        marker={since ? { at: since, label: sharedLabel(since) } : undefined} />
      <table className="mt-5 w-full text-sm">
        <thead className="text-soft">
          <tr>
            {columns.map(({ label, wide }, i) => (
              <th key={label} className={`pb-1 font-normal ${i === 0 ? "text-left" : "pl-3 text-right"} ${wide ? "hidden sm:table-cell" : ""}`}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...centers].sort((a, b) => b.parties - a.parties).map((c) => (
            <tr key={c.dc} className={`relative transition-colors hover:bg-raised ${c.dc === filters.dc ? "bg-raised" : ""}`}>
              <th scope="row" className="py-1.5 text-left font-normal">
                <button type="button" aria-pressed={c.dc === filters.dc} onClick={() => setFilter({ dc: c.dc === filters.dc ? null : c.dc })} className="flex items-center gap-2.5 underline decoration-line underline-offset-4 after:absolute after:inset-0">
                  <span className="size-2.5 rounded-xs" style={{ background: color(c.dc) }} />
                  {c.dc}
                </button>
              </th>
              <td className="hidden py-1.5 pl-3 text-right sm:table-cell">{number(c.parties)}</td>
              {before.length > 0 && <td className="py-1.5 pl-3 text-right text-soft">{percent(share(before, c.dc))}</td>}
              <td className="py-1.5 pl-3 text-right font-medium">{percent((100 * c.parties) / total)}</td>
              <td className="py-1.5 pl-3 text-right">{percent(c.fill_rate)}</td>
              <td className="hidden py-1.5 pl-3 text-right sm:table-cell">{minutes(c.minutes)}</td>
              <td className="py-1.5 pl-3 text-right">{percent(c.visitors)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function Roles({ data }: { data: Dashboard }) {
  const roles = [
    { name: "Tank", share: data.roles.tank, color: "var(--color-tank)" },
    { name: "Healer", share: data.roles.healer, color: "var(--color-healer)" },
    { name: "DPS", share: data.roles.dps, color: "var(--color-dps)" },
  ].flatMap((row) => (row.share === null ? [] : [{ ...row, share: row.share, label: percent(row.share) }]));
  const [scarcest, next] = [...roles].sort((a, b) => b.share - a.share);
  if (!scarcest) return null;
  const clear = next && scarcest.share - next.share >= 3;
  return (
    <Card title={clear ? `${scarcest.name} slots are the hardest to fill` : "Empty slots by role"} note="Slots still empty while a party recruits, by role">
      <Bars rows={roles} max={100} />
    </Card>
  );
}

function Tags({ data }: { data: Dashboard }) {
  const setFilter = useFilter();
  return (
    <Card title="What parties ask for">
      <table className="w-full text-sm">
        <thead className="text-soft">
          <tr>
            {["Tag", "Parties", "Filled", "Time to fill"].map((label, i) => (
              <th key={label} className={`pb-1 font-normal ${i === 0 ? "text-left" : "pl-3 text-right"}`}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.intents.map((row) => (
            <tr key={row.intent} className={`relative transition-colors hover:bg-raised ${row.intent === data.filters.intent ? "bg-raised" : ""}`}>
              <th scope="row" className="py-1.5 text-left font-normal">
                <button type="button" aria-pressed={row.intent === data.filters.intent} onClick={() => setFilter({ intent: row.intent === data.filters.intent ? null : row.intent })} className="text-left underline decoration-line underline-offset-4 after:absolute after:inset-0">
                  {INTENTS.find((i) => i.value === row.intent)?.label}
                </button>
              </th>
              <td className="py-1.5 pl-3 text-right">{number(row.parties)}</td>
              <td className="py-1.5 pl-3 text-right">{percent(row.fill_rate)}</td>
              <td className="py-1.5 pl-3 text-right">{minutes(row.minutes)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

export default function DashboardPage({ loaderData: data }: Route.ComponentProps) {
  const loading = useNavigation().state === "loading";
  const { filters } = data;
  const place = filters.dc || REGIONS.find((r) => r.value === filters.region)!.label;
  return (
    <>
      <FilterBar filters={filters} options={data.options} />
      <h1 className="mt-3 mb-4 flex flex-wrap items-baseline gap-x-3 text-xl font-semibold">
        {filters.fight || "Party Finder"} in {place}
        <span className="text-sm font-normal text-soft">{`${weekLabel(data.start.slice(0, 10))} to ${weekLabel(data.updated.slice(0, 10))}`}</span>
      </h1>
      {data.kpis.parties === 0 ? (
        <p className="rounded-xl bg-card p-8">No parties match these filters. Pick a longer period or more content.</p>
      ) : (
        <div aria-busy={loading} className={`grid gap-3 transition-opacity duration-150 ${loading ? "opacity-50" : ""}`}>
          <Kpis data={data} />
          <div className="grid gap-3 lg:grid-cols-12">
            <BestTimes data={data} className="lg:col-span-8" />
            {data.centers.length > 1 && <Centers data={data} />}
            <Jobs jobs={data.jobs} wide={data.centers.length < 2} />
            {data.weeks.length > 1 && <Trends data={data} />}
            <TimeToFill data={data} />
            <Card title="Fights" note="Pick one to focus the whole page on it" className="lg:col-span-7">
              <FightTable fights={data.fights} selected={filters.fight} />
            </Card>
            <div className="grid gap-3 lg:col-span-5 lg:grid-rows-[auto_1fr]">
              <Roles data={data} />
              <Tags data={data} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
