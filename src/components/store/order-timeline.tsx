import { Check, Circle, X } from "lucide-react";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const FLOW = ["pending", "confirmed", "processing", "shipped", "out_for_delivery", "delivered"] as const;
const LABEL: Record<string, string> = {
  pending: "Order placed",
  confirmed: "Confirmed",
  processing: "Packed & processing",
  shipped: "Shipped",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
};

export function OrderTimeline({ status, timeline }: { status: string; timeline: { status: string; at: string | Date; note?: string | null }[] }) {
  const terminal = ["cancelled", "rejected", "returned"].includes(status);
  const idx = FLOW.indexOf(status as (typeof FLOW)[number]);
  const when = (s: string) => timeline.filter((t) => t.status === s).at(-1)?.at;
  return (
    <div>
      <ol className="relative grid gap-0 sm:grid-cols-6">
        {FLOW.map((s, i) => {
          const done = !terminal && i <= idx;
          return (
            <li key={s} className="flex gap-3 pb-5 sm:flex-col sm:items-center sm:pb-0 sm:text-center">
              <span className={cn("relative z-10 grid size-8 shrink-0 place-items-center rounded-full", done ? "bg-emerald-500 text-white" : "bg-slate-200 text-slate-400")}>
                {done ? <Check className="size-4" /> : <Circle className="size-3" />}
              </span>
              <span>
                <span className={cn("block text-xs font-semibold sm:mt-2", done ? "text-navy" : "text-muted-foreground")}>{LABEL[s]}</span>
                {when(s) && <span className="block text-[11px] text-muted-foreground">{formatDate(when(s), true)}</span>}
              </span>
            </li>
          );
        })}
      </ol>
      {terminal && (
        <p className="mt-4 flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
          <X className="size-4" /> This order was {status}. {timeline.filter((t) => t.status === status).at(-1)?.note ?? ""}
        </p>
      )}
      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-muted-foreground">Full history</summary>
        <ul className="mt-2 space-y-1">
          {timeline.map((t, i) => (
            <li key={i} className="flex justify-between gap-4 border-b py-1.5 last:border-0">
              <span className="capitalize">{t.status.replace(/_/g, " ")}{t.note ? ` — ${t.note}` : ""}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{formatDate(t.at, true)}</span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
