export const REGIONS = [
  { value: "NA", label: "North America", centers: ["Aether", "Crystal", "Dynamis", "Primal"] },
  { value: "EU", label: "Europe", centers: ["Chaos", "Light"] },
  { value: "JP", label: "Japan", centers: ["Elemental", "Gaia", "Mana", "Meteor"] },
  { value: "OCE", label: "Oceania", centers: ["Materia"] },
];

/** First day Party Finder covered the whole region: patch 7.57 in Japan, 7.58 in NA and EU. Same dates as the dbt macro. */
export const REGION_WIDE_SINCE: Record<string, string> = { JP: "2026-10-13", NA: "2026-11-10", EU: "2026-11-10" };

export const CONTENT = [
  { value: "ultimate", label: "Ultimate", color: "var(--color-c1)" },
  { value: "savage", label: "Savage", color: "var(--color-c2)" },
  { value: "extreme", label: "Extreme", color: "var(--color-c3)" },
  { value: "unreal", label: "Unreal", color: "var(--color-c4)" },
  { value: "other", label: "Other", color: "#6b7688" },
];
export const HIGH_END = ["ultimate", "savage", "extreme", "unreal"];

export const INTENTS = [
  { value: "practice", label: "Practice" },
  { value: "cleared", label: "Cleared players only" },
  { value: "none", label: "No tag" },
];

export type Filters = {
  region: string;
  dc: string;
  content: string[];
  fight: string;
  intent: string;
  period: string;
};

export function readFilters(query: URLSearchParams): Filters {
  const region = REGIONS.find((r) => r.value === query.get("region")) ?? REGIONS[0];
  const content = (query.get("content") ?? "").split(",").filter((c) => CONTENT.some((known) => known.value === c));
  const periods = periodOptions(region.value).map((p) => p.value);
  const period = query.get("period") ?? "";
  return {
    region: region.value,
    dc: region.centers.find((dc) => dc === query.get("dc")) ?? "",
    content: content.length > 0 ? content : HIGH_END,
    fight: query.get("fight") ?? "",
    intent: INTENTS.find((i) => i.value === query.get("intent"))?.value ?? "",
    period: periods.includes(period) ? period : periods[0],
  };
}

export function periodOptions(region: string) {
  const since = REGION_WIDE_SINCE[region];
  const fixed = [
    { value: "4", label: "Last 4 weeks" },
    { value: "12", label: "Last 12 weeks" },
    { value: "all", label: "Since April" },
  ];
  if (!since) return [fixed[1], fixed[0], fixed[2]];
  const day = new Date(`${since}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return [{ value: "merged", label: `Since ${day} patch` }, ...fixed];
}

/** Drops params that match the defaults, so shared links stay short. */
export function withParams(current: URLSearchParams, changes: Record<string, string | null>) {
  const next = new URLSearchParams(current);
  for (const [name, value] of Object.entries(changes)) {
    if (value) next.set(name, value);
    else next.delete(name);
  }
  return next;
}
