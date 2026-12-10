import { RANGE_PRESETS } from "@/services/analytics";

/** Date range filter (GET form). Preset select + optional custom from/to dates. */
export function RangeFilter({ action, preset, from, to, extra }: { action: string; preset: string; from?: string; to?: string; extra?: React.ReactNode }) {
  return (
    <form method="get" action={action} className="flex flex-wrap items-center gap-2">
      {extra}
      <select name="range" defaultValue={preset} className="h-9 rounded-lg border bg-white px-2 text-sm" aria-label="Date range">
        {RANGE_PRESETS.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      <input type="date" name="from" defaultValue={from} className="h-9 rounded-lg border bg-white px-2 text-sm" aria-label="From date" />
      <input type="date" name="to" defaultValue={to} className="h-9 rounded-lg border bg-white px-2 text-sm" aria-label="To date" />
      <button className="h-9 rounded-lg bg-navy px-4 text-sm font-medium text-white">Apply</button>
    </form>
  );
}
