"use client";

import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { DIMENSIONS, SCORE_LABELS, type DimensionKey } from "@/lib/scores";

// Categorical slots 1–3 of the validated palette, in fixed order (one per dimension).
// Slots 2–3 are below 3:1 contrast on white, so identity is also carried by a
// distinct marker shape, the legend, the tooltip and the review list (table view).
const SERIES: Record<DimensionKey, { color: string; shape: Shape; nudge: number }> = {
  output_quality: { color: "#257de0", shape: "circle", nudge: 0.06 },
  attendance: { color: "#f47230", shape: "square", nudge: 0 },
  teamwork: { color: "#00b894", shape: "diamond", nudge: -0.06 },
};

type Shape = "circle" | "square" | "diamond";

export interface HistoryPoint extends Record<DimensionKey, number> {
  month: string;
}

/**
 * Line chart of the three dimensions over time, y fixed 1–5. Whole-number scores
 * often coincide, so each line is drawn nudged ~2px from the others (display
 * only: tooltips and labels always show the real score) and has its own marker.
 */
export function ScoreHistoryChart({ points }: { points: HistoryPoint[] }) {
  const data = points.map((point) => ({
    ...point,
    ...Object.fromEntries(DIMENSIONS.map(({ key }) => [`${key}_plot`, point[key] + SERIES[key].nudge])),
  }));
  const summary = points
    .map((p) => `${p.month}: ${DIMENSIONS.map(({ key, label }) => `${label} ${p[key]}`).join(", ")}`)
    .join("; ");

  return (
    <figure className="space-y-2">
      <div className="h-64 w-full" role="img" aria-label={`Score history. ${summary}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -20 }}>
            <CartesianGrid stroke="var(--color-border)" strokeWidth={1} vertical={false} />
            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={{ stroke: "var(--color-border)" }}
              tick={{ fontSize: 12, fill: "var(--color-muted-foreground)" }}
              interval="preserveStartEnd"
              padding={{ left: 8, right: 8 }}
            />
            <YAxis
              domain={[0.8, 5.2]}
              ticks={[1, 2, 3, 4, 5]}
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 12, fill: "var(--color-muted-foreground)" }}
            />
            <Tooltip
              cursor={{ stroke: "var(--color-muted-foreground)", strokeWidth: 1 }}
              content={({ active, label, payload }) => {
                const point = payload?.[0]?.payload as HistoryPoint | undefined;
                if (!active || !point) return null;
                return (
                  <div className="space-y-1 rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
                    <p className="font-medium">{label}</p>
                    {DIMENSIONS.map(({ key, label: name }) => (
                      <p key={key} className="flex items-center gap-2">
                        <MarkerSwatch shape={SERIES[key].shape} color={SERIES[key].color} />
                        <span>{name}</span>
                        <span className="ml-auto pl-3 font-semibold tabular-nums">{point[key]}</span>
                        <span className="text-muted-foreground">{SCORE_LABELS[point[key]]}</span>
                      </p>
                    ))}
                  </div>
                );
              }}
            />
            <Legend
              content={() => (
                <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 pt-2 text-xs text-foreground">
                  {DIMENSIONS.map(({ key, label }) => (
                    <li key={key} className="flex items-center gap-1.5">
                      <MarkerSwatch shape={SERIES[key].shape} color={SERIES[key].color} />
                      {label}
                    </li>
                  ))}
                </ul>
              )}
            />
            {DIMENSIONS.map(({ key, label }) => (
              <Line
                key={key}
                type="linear"
                dataKey={`${key}_plot`}
                name={label}
                stroke={SERIES[key].color}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                dot={(props) => <Marker key={`${key}-${props.index}`} {...props} shape={SERIES[key].shape} color={SERIES[key].color} />}
                activeDot={(props) => (
                  <Marker key={`${key}-active`} {...props} shape={SERIES[key].shape} color={SERIES[key].color} size={6} />
                )}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="text-xs text-muted-foreground">
        Lines are drawn slightly apart where scores are equal; hover a month for the exact scores.
      </figcaption>
    </figure>
  );
}

function Marker({
  cx,
  cy,
  shape,
  color,
  size = 4.5,
}: {
  cx?: number;
  cy?: number;
  shape: Shape;
  color: string;
  size?: number;
}) {
  if (cx == null || cy == null) return null;
  // 2px surface-coloured ring keeps overlapping markers legible.
  const ring = { stroke: "var(--color-card)", strokeWidth: 2, fill: color };
  if (shape === "square") {
    return <rect x={cx - size} y={cy - size} width={size * 2} height={size * 2} rx={1.5} {...ring} />;
  }
  if (shape === "diamond") {
    const d = size * 1.3;
    return <path d={`M${cx} ${cy - d}L${cx + d} ${cy}L${cx} ${cy + d}L${cx - d} ${cy}Z`} {...ring} />;
  }
  return <circle cx={cx} cy={cy} r={size} {...ring} />;
}

function MarkerSwatch({ shape, color }: { shape: Shape; color: string }) {
  return (
    <svg aria-hidden width="16" height="10" viewBox="0 0 16 10" className="shrink-0">
      <line x1="0" y1="5" x2="16" y2="5" stroke={color} strokeWidth="2" />
      <Marker cx={8} cy={5} shape={shape} color={color} size={3.5} />
    </svg>
  );
}
