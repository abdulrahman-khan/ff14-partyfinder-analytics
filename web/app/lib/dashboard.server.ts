import { CONTENT, REGION_WIDE_SINCE, REGIONS, type Filters } from "./filters";
import { gold, publishedAt } from "./gold.server";

export type Kpis = {
  parties: number;
  fill_rate: number | null;
  minutes: number | null;
  visitors: number | null;
  open_now: number;
};
export type HeatRow = { slot: number; posted: number; filled: number; resolved: number; minutes: number | null; open: number };
export type Week = { week: string; parties: number; fill_rate: number | null; minutes: number | null; visitors: number | null; open: number; ultimate?: number; savage?: number; extreme?: number; unreal?: number; other?: number };
export type Fight = { duty: string; category: string; parties: number; change: number | null; fill_rate: number | null; minutes: number | null; weeks: number[] };
export type Job = { job: string; name: string; role: string; share: number; change: number | null };

/** Weeks before this come from an older archive that kept one row per party, so trends start here. */
const TREND_START = "2026-03-31";
const HOUR = 3_600_000;
const iso = (time: number) => new Date(time).toISOString().slice(0, 19).replace("T", " ");

const FILL_RATE = "100.0 * count(*) FILTER (outcome = 'filled') / nullif(count(*) FILTER (outcome IN ('filled', 'expired_partial')), 0)";
const MINUTES = "quantile_disc(minutes_recruiting, 0.5) FILTER (outcome = 'filled')::INTEGER";
const VISITORS = "100.0 * count(*) FILTER (posted_from <> 'home') / nullif(count(posted_from), 0)";
const SLOT = (time: string) => `((dayofweek(${time}) + 6) % 7 * 24 + hour(${time}))::INTEGER`;

const CACHE_SIZE = 200;
const cache = new Map<string, ReturnType<typeof queryDashboard>>();

/** Keeps recent views in memory until new data is published. */
export async function loadDashboard(filters: Filters) {
  const key = `${await publishedAt()} ${JSON.stringify(filters)}`;
  const saved = cache.get(key);
  if (saved) return saved;
  const result = queryDashboard(filters);
  cache.set(key, result);
  result.catch(() => cache.delete(key));
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
  return result;
}

async function queryDashboard(filters: Filters) {
  const [{ first, last }] = await gold<{ first: Date; last: Date }>("SELECT min(hour) AS first, max(hour) AS last FROM {scraped_hours}");
  const end = last.getTime() + HOUR;
  const trendStart = Date.parse(`${TREND_START}T08:00:00Z`);
  const wanted =
    filters.period === "merged"
      ? Date.parse(`${REGION_WIDE_SINCE[filters.region]}T00:00:00Z`)
      : filters.period === "all"
        ? trendStart
        : end - Number(filters.period) * 7 * 24 * HOUR;
  const start = Math.max(wanted, trendStart, first.getTime());
  const length = end - start;
  const weeksInPeriod = length / (7 * 24 * HOUR);
  const hasPrevious = start - length >= trendStart;

  const list = (values: string[]) => values.map((v) => `'${v}'`).join(", "); // values come from fixed lists
  const place = `region = $region${filters.dc ? " AND datacenter = $dc" : ""}`;
  const content = `content_category IN (${list(filters.content)})`;
  // "other" is every category without its own color, such as dungeons, alliance raids and hunts
  const named = list(CONTENT.filter((c) => c.value !== "other").map((c) => c.value));
  const inContent = filters.content.includes("other") ? `(${content} OR content_category NOT IN (${named}))` : content;
  const duty = filters.fight ? "duty = $fight" : inContent;
  const intent = filters.intent ? " AND intent = $intent" : "";
  const scope = `${place} AND ${duty}${intent}`;
  const now = "started_hour >= $start::TIMESTAMP AND started_hour < $end::TIMESTAMP";
  const before = "started_hour >= $before::TIMESTAMP AND started_hour < $start::TIMESTAMP";
  const params = {
    region: filters.region,
    dc: filters.dc,
    fight: filters.fight,
    intent: filters.intent,
    start: iso(start),
    end: iso(end),
    before: iso(start - length),
    trend: TREND_START,
  };
  const fullWeeks = "reset_week >= $trend::DATE AND reset_week < (SELECT max(reset_week) FROM {parties})";

  const kpis = (when: string) =>
    gold<Kpis>(`SELECT count(*)::INTEGER AS parties, ${FILL_RATE} AS fill_rate, ${MINUTES} AS minutes, ${VISITORS} AS visitors FROM {parties} WHERE ${scope} AND ${when}`, params);

  const [[current], previous, heat, open, weekly, weeklyContent, openWeekly, fights, fightWeeks, jobs, centers, travel, minutes, outcomes, intents, [roles], options] =
    await Promise.all([
      kpis(now),
      hasPrevious ? kpis(before) : [],
      gold<Omit<HeatRow, "open">>(
        `SELECT ${SLOT("started_hour")} AS slot, count(*)::INTEGER AS posted,
           count(*) FILTER (outcome = 'filled')::INTEGER AS filled,
           count(*) FILTER (outcome IN ('filled', 'expired_partial'))::INTEGER AS resolved, ${MINUTES} AS minutes
         FROM {parties} WHERE ${scope} AND ${now} GROUP BY 1`,
        params,
      ),
      gold<{ slot: number; open: number }>(
        `WITH hours AS (SELECT ${SLOT("hour")} AS slot, count(*) AS hours FROM {scraped_hours} WHERE hour >= $start::TIMESTAMP GROUP BY 1),
           open AS (SELECT ${SLOT("hour")} AS slot, sum(open_parties) AS open FROM {open_parties} WHERE ${place} AND ${duty} AND hour >= $start::TIMESTAMP GROUP BY 1)
         SELECT slot, coalesce(open, 0) / hours AS open FROM hours LEFT JOIN open USING (slot)`,
        params,
      ),
      gold<Week>(
        `SELECT reset_week::VARCHAR AS week, count(*)::INTEGER AS parties, ${FILL_RATE} AS fill_rate, ${MINUTES} AS minutes, ${VISITORS} AS visitors
         FROM {parties} WHERE ${scope} AND ${fullWeeks} GROUP BY 1 ORDER BY 1`,
        params,
      ),
      gold<{ week: string; category: string; parties: number }>(
        `SELECT reset_week::VARCHAR AS week, CASE WHEN content_category IN (${named}) THEN content_category ELSE 'other' END AS category, count(*)::INTEGER AS parties
         FROM {parties} WHERE ${scope} AND ${fullWeeks} GROUP BY ALL`,
        params,
      ),
      gold<{ week: string; open: number }>(
        `WITH hours AS (SELECT ((date_trunc('week', hour - INTERVAL 32 HOUR) + INTERVAL 1 DAY)::DATE)::VARCHAR AS week, count(*) AS hours FROM {scraped_hours} GROUP BY 1),
           open AS (SELECT ((date_trunc('week', hour - INTERVAL 32 HOUR) + INTERVAL 1 DAY)::DATE)::VARCHAR AS week, sum(open_parties) AS open FROM {open_parties} WHERE ${place} AND ${duty} GROUP BY 1)
         SELECT week, open / hours AS open FROM open JOIN hours USING (week)`,
        params,
      ),
      gold<Omit<Fight, "weeks" | "change"> & { previous: number }>(
        `SELECT duty, any_value(content_category) AS category, count(*) FILTER (${now})::INTEGER AS parties,
           count(*) FILTER (${before})::INTEGER AS previous,
           ${FILL_RATE.replaceAll("FILTER (", `FILTER (${now} AND `)} AS fill_rate, ${MINUTES.replaceAll("FILTER (", `FILTER (${now} AND `)} AS minutes
         FROM {parties} WHERE ${place} AND ${inContent}${intent} AND duty <> 'None' AND started_hour >= $before::TIMESTAMP
         GROUP BY duty HAVING parties > 0 ORDER BY parties DESC LIMIT 150`,
        params,
      ),
      gold<{ duty: string; week: string; parties: number }>(
        `SELECT duty, reset_week::VARCHAR AS week, count(*)::INTEGER AS parties FROM {parties}
         WHERE ${place} AND ${inContent}${intent} AND ${fullWeeks} AND reset_week >= (SELECT max(reset_week) FROM {parties}) - INTERVAL 12 WEEK GROUP BY ALL`,
        params,
      ),
      gold<Omit<Job, "change"> & { previous: number | null }>(
        `WITH seen AS (
           SELECT unnest(jobs) AS job, started_hour >= $start::TIMESTAMP AS is_now FROM {parties}
           WHERE ${scope} AND started_hour >= $before::TIMESTAMP),
         counted AS (SELECT job, count(*) FILTER (is_now) AS n, count(*) FILTER (NOT is_now) AS p FROM seen GROUP BY 1)
         SELECT job, job_name AS name, role, 100.0 * n / nullif(sum(n) OVER (), 0) AS share, 100.0 * p / nullif(sum(p) OVER (), 0) AS previous
         FROM counted JOIN {job_names} USING (job) ORDER BY share DESC`,
        params,
      ),
      gold<{ week: string; dc: string; share: number }>(
        `SELECT reset_week::VARCHAR AS week, datacenter AS dc, 100.0 * count(*) / sum(count(*)) OVER (PARTITION BY reset_week) AS share
         FROM {parties} WHERE region = $region AND ${duty}${intent} AND ${fullWeeks} GROUP BY reset_week, datacenter ORDER BY 1`,
        params,
      ),
      gold<{ dc: string; parties: number; fill_rate: number | null; minutes: number | null; visitors: number | null }>(
        `SELECT datacenter AS dc, count(*)::INTEGER AS parties, ${FILL_RATE} AS fill_rate, ${MINUTES} AS minutes, ${VISITORS} AS visitors
         FROM {parties} WHERE region = $region AND ${duty}${intent} AND ${now} GROUP BY 1 ORDER BY 2 DESC`,
        params,
      ),
      gold<{ bucket: number; parties: number }>(
        `SELECT least(minutes_recruiting // 15, 6)::INTEGER AS bucket, count(*)::INTEGER AS parties FROM {parties}
         WHERE ${scope} AND ${now} AND outcome = 'filled' GROUP BY 1 ORDER BY 1`,
        params,
      ),
      gold<{ outcome: string; parties: number }>(
        `SELECT outcome, count(*)::INTEGER AS parties FROM {parties} WHERE ${scope} AND ${now} GROUP BY 1`,
        params,
      ),
      gold<{ intent: string; parties: number; fill_rate: number | null; minutes: number | null }>(
        `SELECT intent, count(*)::INTEGER AS parties, ${FILL_RATE} AS fill_rate, ${MINUTES} AS minutes FROM {parties}
         WHERE ${place} AND ${duty} AND ${now} GROUP BY 1 ORDER BY 2 DESC`,
        params,
      ),
      gold<{ tank: number | null; healer: number | null; dps: number | null }>(
        // eight-player parties are 2 tanks, 2 healers and 4 DPS
        `SELECT 100 * avg(open_tank) / 2 AS tank, 100 * avg(open_healer) / 2 AS healer, 100 * avg(open_dps) / 4 AS dps
         FROM {parties} WHERE ${scope} AND ${now} AND slots_total = 8`,
        params,
      ),
      gold<{ duty: string; category: string }>(
        `SELECT duty, any_value(content_category) AS category FROM {parties}
         WHERE region = $region AND duty <> 'None' AND started_hour >= $start::TIMESTAMP GROUP BY 1 ORDER BY count(*) DESC`,
        params,
      ),
    ]);

  const openBySlot = new Map(open.map((row) => [row.slot, row.open]));
  const openByWeek = new Map(openWeekly.map((row) => [row.week, row.open]));
  const weeks: Week[] = weekly.map((row) => ({ ...row, open: openByWeek.get(row.week) ?? 0 }));
  const byWeek = new Map(weeks.map((row) => [row.week, row as Record<string, unknown>]));
  for (const row of weeklyContent) byWeek.get(row.week)![row.category] = row.parties;
  const sparkWeeks = [...new Set(fightWeeks.map((row) => row.week))].sort();
  const fightCounts = new Map(fightWeeks.map((row) => [`${row.week}|${row.duty}`, row.parties]));
  const centerWeeks = new Map<string, Record<string, unknown>>();
  for (const row of centers) centerWeeks.set(row.week, { ...(centerWeeks.get(row.week) ?? { week: row.week }), [row.dc]: row.share });
  const regionCenters = REGIONS.find((r) => r.value === filters.region)!.centers;

  return {
    filters,
    updated: last.toISOString(),
    start: new Date(start).toISOString(),
    weeksInPeriod,
    kpis: current,
    previous: previous[0] ?? null,
    peakOpen: Math.max(0, ...open.map((row) => row.open)),
    heat: open.map(({ slot }) => ({
      ...(heat.find((row) => row.slot === slot) ?? { slot, posted: 0, filled: 0, resolved: 0, minutes: null }),
      open: openBySlot.get(slot) ?? 0,
    })) as HeatRow[],
    weeks,
    fights: fights.map(({ previous: old, ...row }) => ({
      ...row,
      change: hasPrevious && old >= 20 ? (100 * (row.parties - old)) / old : null,
      weeks: sparkWeeks.map((week) => fightCounts.get(`${week}|${row.duty}`) ?? 0),
    })) as Fight[],
    jobs: jobs.map(({ previous: old, ...row }) => ({ ...row, change: hasPrevious && old !== null ? row.share - old : null })) as Job[],
    centers: regionCenters.map((dc) => travel.find((row) => row.dc === dc)).filter((row) => row !== undefined),
    centerWeeks: [...centerWeeks.values()].map((row) => ({ ...Object.fromEntries(regionCenters.map((dc) => [dc, 0])), ...row })),
    minutes,
    outcomes: Object.fromEntries(outcomes.map((row) => [row.outcome, row.parties])) as Record<string, number>,
    intents,
    roles,
    options,
  };
}

export type Dashboard = Awaited<ReturnType<typeof loadDashboard>>;
