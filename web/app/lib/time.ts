import { useRouteLoaderData } from "react-router";

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** One value per hour of the week. Slot 0 is Monday 00:00. */
export type WeekSlot = { slot: number };

export function useTimeZone() {
  return useRouteLoaderData<{ timeZone: string }>("root")?.timeZone ?? "UTC";
}

/** Whole hours to add to UTC right now; half-hour zones round down. */
export function utcOffset(timeZone: string, now = new Date()) {
  const local = new Date(now.toLocaleString("en-US", { timeZone }));
  const utc = new Date(now.toLocaleString("en-US", { timeZone: "UTC" }));
  return Math.floor((local.getTime() - utc.getTime()) / 3_600_000);
}

export const wrap = (slot: number) => ((slot % 168) + 168) % 168;

export const toLocal = <T extends WeekSlot>(rows: T[], offset: number) =>
  rows.map((row) => ({ ...row, slot: wrap(row.slot + offset) }));

export function hourLabel(hour: number) {
  const h = ((hour % 24) + 24) % 24;
  return `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`;
}

export function weekLabel(week: string) {
  return new Date(`${week}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function zoneName(timeZone: string) {
  return timeZone === "UTC" ? "UTC" : timeZone.split("/").pop()!.replaceAll("_", " ") + " time";
}
