import { wrap } from "./time";

export type FillSlot = { slot: number; filled: number; resolved: number };
export type OpenSlot = { slot: number; open: number };

export const MIN_PARTIES = 20;

/** Lower end of the 95% interval, so a lucky 3 out of 3 does not beat a solid 80 out of 100. */
function cautiousRate(filled: number, total: number) {
  const z = 1.96;
  const p = filled / total;
  const spread = z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total));
  return (p + (z * z) / (2 * total) - spread) / (1 + (z * z) / total);
}

/** Pulls hours with few parties toward the average, so 1 out of 1 does not look like a sure thing. */
export function steadyRates<T extends FillSlot>(rows: T[]) {
  const weight = 10;
  const resolved = rows.reduce((n, row) => n + row.resolved, 0);
  const average = rows.reduce((n, row) => n + row.filled, 0) / Math.max(resolved, 1);
  return rows.map((row) => ({ ...row, rate: (row.filled + weight * average) / (row.resolved + weight) }));
}

function threeHourWindows<T extends { slot: number }>(rows: T[]) {
  const bySlot = new Map(rows.map((row) => [row.slot, row]));
  return Array.from({ length: 168 }, (_, start) => ({
    start,
    rows: [0, 1, 2].map((i) => bySlot.get(wrap(start + i))).filter((row) => row !== undefined),
  }));
}

/** Best windows first, skipping any that overlap a better one. */
function pickSeparate<T extends { start: number; score: number }>(windows: T[], count: number) {
  const picked: T[] = [];
  for (const window of windows.sort((a, b) => b.score - a.score)) {
    if (picked.length === count) break;
    if (picked.every((p) => Math.min(wrap(p.start - window.start), wrap(window.start - p.start)) >= 3)) picked.push(window);
  }
  return picked;
}

/** The three-hour windows when parties fill most reliably. */
export function bestTimesToPost(rows: FillSlot[], count = 3) {
  const windows = threeHourWindows(rows).map((window) => {
    const filled = window.rows.reduce((n, row) => n + row.filled, 0);
    const resolved = window.rows.reduce((n, row) => n + row.resolved, 0);
    return { start: window.start, filled, resolved, score: resolved < MIN_PARTIES ? 0 : cautiousRate(filled, resolved) };
  });
  return pickSeparate(windows.filter((window) => window.score > 0), count);
}

/** The three-hour windows with the most parties open. */
export function bestTimesToJoin(rows: OpenSlot[], count = 3) {
  const windows = threeHourWindows(rows).map((window) => ({
    start: window.start,
    score: window.rows.reduce((n, row) => n + row.open, 0) / 3,
  }));
  return pickSeparate(windows.filter((window) => window.score >= 0.5), count);
}
