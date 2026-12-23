import { useState } from "react";
import type { Fight } from "~/lib/dashboard.server";
import { CONTENT } from "~/lib/filters";
import { minutes, number, percent, shortDuty } from "~/lib/format";
import { Change, Sparkline } from "./Card";
import { useFilter } from "./FilterBar";

type Column = "parties" | "change" | "fill_rate" | "minutes";
const COLUMNS: { key: Column; label: string; hide?: string }[] = [
  { key: "parties", label: "Parties" },
  { key: "change", label: "Change", hide: "hidden sm:table-cell" },
  { key: "fill_rate", label: "Filled" },
  { key: "minutes", label: "Time to fill", hide: "hidden sm:table-cell" },
];
const SHOWN = 10;

export function FightTable({ fights, selected }: { fights: Fight[]; selected: string }) {
  const setFilter = useFilter();
  const [sort, setSort] = useState<{ key: Column; down: boolean }>({ key: "parties", down: true });
  const [all, setAll] = useState(false);
  const sorted = [...fights].sort((a, b) => {
    const [x, y] = [a[sort.key], b[sort.key]];
    if (x === null || y === null) return Number(x === null) - Number(y === null);
    return sort.down ? y - x : x - y;
  });
  return (
    <>
      <table className="w-full text-sm">
        <thead className="text-soft">
          <tr>
            <th className="pb-2 text-left font-normal">Fight</th>
            <th className="hidden pb-2 text-left font-normal md:table-cell">Last 12 weeks</th>
            {COLUMNS.map((column) => (
              <th key={column.key} aria-sort={sort.key === column.key ? (sort.down ? "descending" : "ascending") : "none"} className={`pb-2 pl-3 text-right font-normal ${column.hide ?? ""}`}>
                <button type="button" onClick={() => setSort({ key: column.key, down: sort.key === column.key ? !sort.down : true })} className={`whitespace-nowrap hover:text-ink ${sort.key === column.key ? "text-ink" : ""}`}>
                  {column.label}
                  <span aria-hidden className="inline-block w-3 text-right">{sort.key === column.key ? (sort.down ? "↓" : "↑") : ""}</span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.slice(0, all ? undefined : SHOWN).map((fight) => {
            const content = CONTENT.find((c) => c.value === fight.category) ?? CONTENT[CONTENT.length - 1];
            return (
              <tr key={fight.duty} className={`group relative transition-colors hover:bg-raised ${fight.duty === selected ? "bg-raised" : ""}`}>
                <th scope="row" className="py-2 text-left font-normal">
                  <button type="button" aria-pressed={fight.duty === selected} onClick={() => setFilter({ fight: fight.duty === selected ? null : fight.duty })} className="flex items-baseline gap-2.5 text-left after:absolute after:inset-0">
                    <span title={content.label} className="size-2.5 shrink-0 rounded-xs" style={{ background: content.color }} />
                    <span className="underline decoration-line underline-offset-4 group-hover:decoration-ink">{shortDuty(fight.duty)}</span>
                  </button>
                </th>
                <td className="hidden py-1 md:table-cell">
                  <Sparkline values={fight.weeks} className="h-6 w-28" color={content.color} />
                </td>
                <td className="py-2 pr-3 pl-3 text-right">{number(fight.parties)}</td>
                <td className="hidden py-2 pr-3 pl-3 text-right sm:table-cell">{fight.change === null ? "-" : <Change value={fight.change} />}</td>
                <td className="py-2 pr-3 pl-3 text-right">{percent(fight.fill_rate)}</td>
                <td className="hidden py-2 pr-3 pl-3 text-right whitespace-nowrap sm:table-cell">{minutes(fight.minutes)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {fights.length > SHOWN && (
        <button type="button" onClick={() => setAll(!all)} className="mt-3 self-start text-sm text-soft underline underline-offset-4 hover:text-ink">
          {all ? "Show fewer" : `Show all ${fights.length}`}
        </button>
      )}
    </>
  );
}
