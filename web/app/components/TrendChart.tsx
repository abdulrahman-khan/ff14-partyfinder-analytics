import { Area, AreaChart, CartesianGrid, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { weekLabel } from "~/lib/time";

export type Series = { key: string; name: string; color: string };

const AXIS = { fill: "var(--color-soft)", fontSize: 12 };

export function TrendChart({ rows, x = "week", series, format, stacked = false, max, marker, from, height = "h-72" }: {
  rows: Record<string, unknown>[];
  x?: string;
  series: Series[];
  format: (value: number) => string;
  stacked?: boolean;
  max?: number;
  /** A date to mark with a line and a label. */
  marker?: { at: string; label: string };
  /** Shades the chart from this point on. */
  from?: string;
  height?: string;
}) {
  const points = rows.map((row) => String(row[x]));
  const markerAt = marker && points.find((point) => point >= marker.at);
  const fromAt = from && points.find((point) => point >= from);
  return (
    <div>
      {series.length > 1 && (
        <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {series.map((s) => (
            <li key={s.key} className="flex items-center gap-2">
              <span className="size-2.5 rounded-xs" style={{ background: s.color }} />
              {s.name}
            </li>
          ))}
        </ul>
      )}
      <div className={height}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={rows} margin={{ top: 20, right: 4, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--color-line)" strokeOpacity={0.6} />
            <XAxis dataKey={x} tickFormatter={weekLabel} tick={AXIS} tickLine={false} axisLine={false} minTickGap={36} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} width={44} domain={[0, max ?? "auto"]} allowDataOverflow={max !== undefined} tickFormatter={format} />
            {fromAt && fromAt !== points[0] && <ReferenceArea x1={fromAt} x2={points[points.length - 1]} fill="var(--color-raised)" fillOpacity={0.6} />}
            <Tooltip
              cursor={{ stroke: "var(--color-soft)" }}
              labelFormatter={(value) => (x === "week" ? `Week of ${weekLabel(String(value))}` : weekLabel(String(value)))}
              formatter={(value, name) => [format(Number(value)), name]}
              contentStyle={{ background: "var(--color-raised)", border: "none", borderRadius: 8, fontSize: 14 }}
              itemStyle={{ color: "var(--color-ink)", padding: 0 }}
              labelStyle={{ color: "var(--color-soft)" }}
            />
            {series.map((s) => (
              <Area
                key={s.key}
                dataKey={s.key}
                name={s.name}
                type="linear"
                stackId={stacked ? "all" : undefined}
                stroke={stacked ? "var(--color-card)" : s.color}
                strokeWidth={stacked ? 1 : 2}
                fill={s.color}
                fillOpacity={stacked ? 0.95 : 0.12}
                dot={!stacked && rows.length < 12 ? { r: 3, fill: s.color, fillOpacity: 1 } : false}
                isAnimationActive={false}
              />
            ))}
            {marker && markerAt && (
              <ReferenceLine x={markerAt} stroke="var(--color-ink)" strokeDasharray="4 4" label={{ value: marker.label, position: "insideTopRight", dy: -20, fill: "var(--color-ink)", fontSize: 12 }} />
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
