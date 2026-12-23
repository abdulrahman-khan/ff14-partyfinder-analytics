import type { ReactNode } from "react";

export function Card({ title, note, aside, className = "", children }: { title: string; note?: ReactNode; aside?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`flex min-w-0 flex-col rounded-xl bg-card p-4 sm:p-5 ${className}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div>
          <h2 className="font-semibold">{title}</h2>
          {note && <p className="mt-0.5 text-sm text-soft">{note}</p>}
        </div>
        {aside}
      </div>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  );
}

export function Tabs<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap rounded-lg bg-page p-0.5 text-sm">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className="h-7 rounded-md px-2.5 whitespace-nowrap text-soft transition-colors hover:text-ink aria-pressed:bg-raised aria-pressed:text-ink"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Change({ value, unit = "%", lowerIsBetter = false }: { value: number | null; unit?: string; lowerIsBetter?: boolean }) {
  if (value === null) return null;
  const rounded = Math.abs(value) < 10 && unit !== "%" ? Math.round(value * 10) / 10 : Math.round(value);
  if (rounded === 0) return <span className="text-soft">No change</span>;
  const good = rounded > 0 !== lowerIsBetter;
  return (
    <span className={good ? "text-good" : "text-bad"}>
      {rounded > 0 ? "+" : ""}
      {rounded.toLocaleString("en-US")}
      {unit}
    </span>
  );
}

export function Sparkline({ values, className = "h-8 w-24", color = "var(--color-gold)" }: { values: (number | null)[]; className?: string; color?: string }) {
  const known = values.filter((value) => value !== null);
  if (known.length < 2) return <span className={className} />;
  const max = Math.max(...known);
  const min = Math.min(...known);
  const x = (i: number) => (100 * i) / (values.length - 1);
  const y = (value: number) => 28 - (26 * (value - min)) / (max - min || 1);
  const points = values.flatMap((value, i) => (value === null ? [] : [`${x(i).toFixed(1)},${y(value).toFixed(1)}`]));
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden className={className}>
      <polygon points={`${points[0].split(",")[0]},30 ${points.join(" ")} 100,30`} fill={color} opacity={0.12} />
      <polyline points={points.join(" ")} fill="none" stroke={color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
