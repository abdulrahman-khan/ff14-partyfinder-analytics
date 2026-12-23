export type Bar = { name: string; share: number; label: string; detail?: string; color?: string };

export function Bars({ rows, max }: { rows: Bar[]; max?: number }) {
  const top = max ?? Math.max(...rows.map((row) => row.share), 1);
  return (
    <table className="w-full text-sm">
      <tbody>
        {rows.map((row) => (
          <tr key={row.name}>
            <th scope="row" className="w-px py-1.5 pr-3 text-left font-normal whitespace-nowrap">
              {row.name}
            </th>
            <td className="py-1.5">
              <div className="h-4 rounded-r-xs" style={{ width: `${(100 * row.share) / top}%`, background: row.color ?? "var(--color-gold)" }} />
            </td>
            <td className="w-px py-1.5 pl-3 text-right whitespace-nowrap">{row.label}</td>
            {row.detail !== undefined && <td className="w-px py-1.5 pl-3 text-right whitespace-nowrap text-soft">{row.detail}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
