import { useState } from "react";
import { useSearchParams } from "react-router";
import { CONTENT, HIGH_END, INTENTS, periodOptions, REGIONS, withParams, type Filters } from "~/lib/filters";
import { shortDuty } from "~/lib/format";
import { Tabs } from "./Card";

export function useFilter() {
  const [params, setParams] = useSearchParams();
  return (changes: Record<string, string | null>) =>
    setParams(withParams(params, changes), { preventScrollReset: true });
}

const SELECT = "h-9 min-w-0 rounded-lg bg-raised px-2.5 text-sm";

function FightPicker({ fight, options }: { fight: string; options: { duty: string; category: string }[] }) {
  const setFilter = useFilter();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(0);
  const words = search.toLowerCase().split(/\s+/);
  const found = options.filter((o) => words.every((word) => o.duty.toLowerCase().includes(word))).slice(0, 40);

  const choose = (duty: string | null) => {
    setFilter({ fight: duty });
    setOpen(false);
    setSearch("");
  };

  return (
    <div className="relative w-full sm:w-52">
      <input
        role="combobox"
        aria-label="Fight"
        aria-expanded={open}
        aria-controls="fight-list"
        aria-activedescendant={open && found[active] ? `fight-${active}` : undefined}
        placeholder="Search for a fight"
        value={open ? search : fight}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(event) => {
          setSearch(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
          if (event.key === "Enter" && found[active]) choose(found[active].duty);
          const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
          if (!step) return;
          event.preventDefault();
          const next = Math.min(Math.max(active + step, 0), found.length - 1);
          setActive(next);
          document.getElementById(`fight-${next}`)?.scrollIntoView({ block: "nearest" });
        }}
        className={`h-9 w-full rounded-lg bg-raised pr-14 pl-3 text-sm placeholder:text-soft ${fight && !open ? "ring-1 ring-gold" : ""}`}
      />
      {fight && !open && (
        <button type="button" onClick={() => choose(null)} className="absolute inset-y-0 right-0 px-3 text-sm text-soft hover:text-ink">
          Clear
        </button>
      )}
      {open && (
        <ul id="fight-list" role="listbox" onMouseDown={(event) => event.preventDefault()} /* keeps focus in the input */ className="absolute z-30 mt-1 max-h-80 w-full overflow-auto rounded-lg bg-raised p-1 text-sm shadow-xl shadow-black/50">
          {found.map((option, i) => (
            <li
              key={option.duty}
              id={`fight-${i}`}
              role="option"
              aria-selected={i === active}
              onPointerEnter={() => setActive(i)}
              onClick={() => choose(option.duty)}
              className="flex cursor-pointer items-baseline justify-between gap-3 rounded-md px-2.5 py-1.5 aria-selected:bg-line"
            >
              {shortDuty(option.duty)}
              <span className="shrink-0 text-soft">{CONTENT.find((c) => c.value === option.category)?.label}</span>
            </li>
          ))}
          {found.length === 0 && <li className="px-2.5 py-1.5 text-soft">No fight matches</li>}
        </ul>
      )}
    </div>
  );
}

export function FilterBar({ filters, options }: { filters: Filters; options: { duty: string; category: string }[] }) {
  const setFilter = useFilter();
  const region = REGIONS.find((r) => r.value === filters.region)!;
  const toggleContent = (value: string) => {
    const next = filters.content.includes(value) ? filters.content.filter((c) => c !== value) : [...filters.content, value];
    const isDefault = next.length === HIGH_END.length && HIGH_END.every((c) => next.includes(c));
    setFilter({ content: isDefault ? null : next.join(",") || null, fight: null });
  };
  const changed = filters.dc || filters.fight || filters.intent || filters.content.join() !== HIGH_END.join();

  return (
    <div className="z-20 -mx-4 flex flex-wrap items-center gap-2 bg-page px-4 py-3 sm:-mx-6 sm:px-6 lg:sticky lg:top-0">
      <Tabs
        label="Region"
        value={filters.region}
        options={REGIONS.map((r) => ({ value: r.value, label: r.value }))}
        onChange={(value) => setFilter({ region: value === "NA" ? null : value, dc: null, period: null })}
      />
      {region.centers.length > 1 && (
        <select aria-label="Data center" value={filters.dc} onChange={(e) => setFilter({ dc: e.target.value || null })} className={SELECT}>
          <option value="">All data centers</option>
          {region.centers.map((dc) => (
            <option key={dc}>{dc}</option>
          ))}
        </select>
      )}
      <FightPicker fight={filters.fight} options={options} />
      <div role="group" aria-label="Content" className="flex flex-wrap gap-1">
        {CONTENT.map((c) => (
          <button
            key={c.value}
            type="button"
            aria-pressed={!filters.fight && filters.content.includes(c.value)}
            onClick={() => toggleContent(c.value)}
            className="group flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm text-soft transition-colors hover:text-ink aria-pressed:bg-raised aria-pressed:text-ink"
          >
            <span className="size-2.5 rounded-xs opacity-40 group-aria-pressed:opacity-100" style={{ background: c.color }} />
            {c.label}
          </button>
        ))}
      </div>
      <select aria-label="Party tag" value={filters.intent} onChange={(e) => setFilter({ intent: e.target.value || null })} className={`${SELECT} w-32`}>
        <option value="">Any tag</option>
        {INTENTS.map((i) => (
          <option key={i.value} value={i.value}>
            {i.label}
          </option>
        ))}
      </select>
      <select aria-label="Period" value={filters.period} onChange={(e) => setFilter({ period: e.target.value })} className={SELECT}>
        {periodOptions(filters.region).map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
      </select>
      {changed && (
        <button type="button" onClick={() => setFilter({ dc: null, fight: null, intent: null, content: null })} className="h-9 px-2 text-sm text-soft underline underline-offset-4 hover:text-ink">
          Reset
        </button>
      )}
    </div>
  );
}
