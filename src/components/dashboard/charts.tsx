"use client";

import { ResponsiveContainer, AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";

// Validated with the dataviz palette checker (light surface): both pass lightness, chroma, CVD and contrast.
const NAVY = "#3a5bb0";
const ORANGE = "#e85a05";

const fmtShort = (n: number) => (n >= 100000 ? `${(n / 100000).toFixed(1)}L` : n >= 1000 ? `${(n / 1000).toFixed(0)}k` : String(n));
const fmtDate = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short" });

function Tip({ active, payload, label, money }: { active?: boolean; payload?: { value: number }[]; label?: string; money?: boolean }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border bg-white px-3 py-2 text-xs shadow-md">
      <p className="text-muted-foreground">{label && /^\d{4}-/.test(label) ? fmtDate(label) : label}</p>
      <p className="font-semibold text-navy">{money ? `Rs. ${payload[0].value.toLocaleString("en-IN")}` : payload[0].value.toLocaleString("en-IN")}</p>
    </div>
  );
}

/** Single-series area chart (revenue). Title names the series, so no legend. */
export function RevenueChart({ data }: { data: { date: string; revenue: number }[] }) {
  return (
    <div className="h-64" role="img" aria-label="Daily revenue chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={NAVY} stopOpacity={0.25} />
              <stop offset="100%" stopColor={NAVY} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="#eef0f4" />
          <XAxis dataKey="date" tickFormatter={fmtDate} tick={{ fontSize: 11, fill: "#6b7280" }} axisLine={false} tickLine={false} minTickGap={24} />
          <YAxis tickFormatter={fmtShort} tick={{ fontSize: 11, fill: "#6b7280" }} axisLine={false} tickLine={false} width={44} />
          <Tooltip content={<Tip money />} cursor={{ stroke: "#c7cdd9", strokeDasharray: "3 3" }} />
          <Area type="monotone" dataKey="revenue" stroke={NAVY} strokeWidth={2} fill="url(#rev)" activeDot={{ r: 4, strokeWidth: 2, stroke: "#fff" }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Single-series bar chart (order counts). */
export function OrdersChart({ data }: { data: { date: string; orders: number }[] }) {
  return (
    <div className="h-64" role="img" aria-label="Daily orders chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#eef0f4" />
          <XAxis dataKey="date" tickFormatter={fmtDate} tick={{ fontSize: 11, fill: "#6b7280" }} axisLine={false} tickLine={false} minTickGap={24} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#6b7280" }} axisLine={false} tickLine={false} width={32} />
          <Tooltip content={<Tip />} cursor={{ fill: "#f3f4f6" }} />
          <Bar dataKey="orders" fill={ORANGE} radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
