"use client";

import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { DIMENSIONS, type DimensionKey } from "@/lib/scores";

// Categorical slots 1–3 of the validated palette (fixed order, one per dimension).
// Contrast of slots 2–3 vs white is below 3:1, so identity is also carried by the
// legend, the tooltip and the timeline below (the chart's table view).
const COLORS: Record<DimensionKey, string> = {
  output_quality: "#257de0",
  attendance: "#f47230",
  teamwork: "#00b894",
};

export interface HistoryPoint extends Record<DimensionKey, number> {
  month: string;
}

export function HistoryChart({ points }: { points: HistoryPoint[] }) {
  const summary = points
    .map((p) => `${p.month}: ${DIMENSIONS.map(({ key, label }) => `${label} ${p[key]}`).join(", ")}`)
    .join("; ");
  return (
    <figure className="space-y-2">
      <div className="h-64 w-full" role="img" aria-label={`Score history. ${summary}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: -20 }}>
            <CartesianGrid stroke="var(--color-border)" strokeWidth={1} vertical={false} />
            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={{ stroke: "var(--color-border)" }}
              tick={{ fontSize: 12, fill: "var(--color-muted-foreground)" }}
              interval="preserveStartEnd"
            />
            <YAxis
              domain={[1, 5]}
              ticks={[1, 2, 3, 4, 5]}
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 12, fill: "var(--color-muted-foreground)" }}
            />
            <Tooltip
              cursor={{ stroke: "var(--color-muted-foreground)", strokeWidth: 1 }}
              contentStyle={{
                borderRadius: 8,
                border: "1px solid var(--color-border)",
                fontSize: 12,
                color: "var(--color-foreground)",
              }}
              itemStyle={{ color: "var(--color-foreground)", padding: 0 }}
            />
            <Legend
              iconType="plainline"
              wrapperStyle={{ fontSize: 12, color: "var(--color-foreground)", paddingTop: 8 }}
            />
            {DIMENSIONS.map(({ key, label }) => (
              <Line
                key={key}
                type="monotone"
                dataKey={key}
                name={label}
                stroke={COLORS[key]}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                dot={{ r: 4, fill: COLORS[key], stroke: "var(--color-card)", strokeWidth: 2 }}
                activeDot={{ r: 5, stroke: "var(--color-card)", strokeWidth: 2 }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
