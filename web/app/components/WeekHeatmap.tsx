import { useState, type KeyboardEvent } from "react";
import { hourLabel, WEEKDAYS } from "~/lib/time";

export type HeatCell = { slot: number; value: number | null; text: string; detail: string };

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const DAYS = [6, 0, 1, 2, 3, 4, 5]; // Sunday first, like a calendar; slots count from Monday
const MOVES: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
const EDGE = "var(--color-ink)";

export function WeekHeatmap({ label, cells, reverse = false, highlight, caption }: {
  label: string;
  cells: HeatCell[];
  /** For measures where a small number is the good one. */
  reverse?: boolean;
  /** First hours of the three-hour windows to outline. */
  highlight: number[];
  /** Replaced by the hour under the pointer. */
  caption: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const [focusable, setFocusable] = useState(DAYS[0] * 24);
  const bySlot = new Map(cells.map((cell) => [cell.slot, cell]));
  const values = cells.flatMap((cell) => (cell.value === null ? [] : [cell.value])).sort((a, b) => a - b);
  const min = values[Math.floor(values.length * 0.02)] ?? 0;
  const range = (values[Math.ceil(values.length * 0.98) - 1] ?? 1) - min || 1; // one odd hour must not wash out the rest

  const strength = (value: number) => {
    const share = Math.min(Math.max((value - min) / range, 0), 1);
    return Math.round(6 + 94 * (reverse ? 1 - share : share));
  };
  const outline = (slot: number) => {
    const step = Math.min(...highlight.map((start) => (slot - start + 168) % 168));
    if (step > 2) return undefined;
    const sides = [`inset 2px 0 ${EDGE}`, `inset -2px 0 ${EDGE}`];
    if (step === 0 || slot % 24 === 0) sides.push(`inset 0 2px ${EDGE}`);
    if (step === 2 || slot % 24 === 23) sides.push(`inset 0 -2px ${EDGE}`);
    return sides.join(", ");
  };

  const move = (event: KeyboardEvent, column: number, hour: number) => {
    const step = MOVES[event.key];
    if (!step) return;
    event.preventDefault();
    const day = DAYS[column + step[0]];
    if (day === undefined || HOURS[hour + step[1]] === undefined) return;
    const next = day * 24 + hour + step[1];
    setFocusable(next);
    event.currentTarget.closest("table")?.querySelector<HTMLElement>(`[data-slot="${next}"]`)?.focus();
  };

  const activeDay = active === null ? null : Math.floor(active / 24);
  const activeHour = active === null ? null : active % 24;
  return (
    <div>
      <table aria-label={label} className="w-full table-fixed border-separate border-spacing-x-[3px] border-spacing-y-px text-xs" onMouseLeave={() => setActive(null)}>
        <thead>
          <tr>
            <th className="w-11 sm:w-14">
              <span className="sr-only">Hour</span>
            </th>
            {DAYS.map((day) => (
              <th key={day} scope="col" className={`pb-1.5 text-sm font-medium ${day === activeDay ? "text-gold" : ""}`}>
                <span className="sm:hidden">{WEEKDAYS[day].slice(0, 3)}</span>
                <span className="hidden sm:inline">{WEEKDAYS[day]}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {HOURS.map((hour) => (
            <tr key={hour}>
              <th scope="row" className={`pr-1.5 text-right font-normal whitespace-nowrap ${hour === activeHour ? "text-gold" : "text-soft"}`}>
                {hourLabel(hour)}
              </th>
              {DAYS.map((day, column) => {
                const slot = day * 24 + hour;
                const cell = bySlot.get(slot);
                const known = cell?.value != null;
                const share = known ? strength(cell.value!) : 0;
                return (
                  <td
                    key={day}
                    data-slot={slot}
                    tabIndex={slot === focusable ? 0 : -1}
                    onMouseEnter={() => setActive(slot)}
                    onFocus={() => setActive(slot)}
                    onBlur={() => setActive(null)}
                    onClick={() => setActive(slot)}
                    onKeyDown={(event) => move(event, column, hour)}
                    className={`h-5 text-center focus-visible:outline-offset-0 ${share > 62 ? "text-page" : "text-ink"}`}
                    style={{
                      background: known ? `color-mix(in oklab, var(--color-gold) ${share}%, var(--color-card))` : "var(--color-page)",
                      boxShadow: outline(slot),
                    }}
                  >
                    {known && cell.text}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className={`mt-3 min-h-10 text-sm sm:min-h-5 ${active === null ? "text-soft" : ""}`}>
        {active === null
          ? caption
          : `${WEEKDAYS[activeDay!]}, ${hourLabel(activeHour!)} to ${hourLabel(activeHour! + 1)}: ${bySlot.get(active)?.detail ?? "no parties"}`}
      </p>
    </div>
  );
}
