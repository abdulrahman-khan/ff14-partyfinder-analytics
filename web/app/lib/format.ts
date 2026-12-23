export const number = (value: number) => Math.round(value).toLocaleString("en-US");
export const percent = (value: number | null) => (value === null ? "-" : `${Math.round(value)}%`);
export const minutes = (value: number | null) => (value === null ? "-" : `${value} min`);

export function compact(value: number) {
  return Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

/** AAC Heavyweight M4 (Savage) -> AAC Heavyweight M4. The category is always shown next to it. */
export const shortDuty = (duty: string) => duty.replace(/ \((Savage|Ultimate|Extreme|Unreal)\)$/, "").replace("The Minstrel's Ballad: ", "");
