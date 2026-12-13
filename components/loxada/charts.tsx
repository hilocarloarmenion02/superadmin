"use client";

import { ForecastPoint } from "@/lib/types";

export function BarChartSvg({
  data,
  valueFormatter,
  barColorClass = "fill-indigo-500",
}: {
  data: { label: string; value: number; subLabel?: string }[];
  valueFormatter?: (v: number) => string;
  barColorClass?: string;
}) {
  if (data.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground">
        No live data available yet.
      </div>
    );
  }
  const maxVal = Math.max(...data.map((d) => d.value), 1);
  const height = 180;
  const barWidth = 36;
  const gap = 20;
  const width = Math.max(320, data.length * (barWidth + gap) + 32);

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height + 40}`}
        className="w-full h-56 min-w-[300px]"
        role="img"
        aria-label="Bar chart"
      >
        {[0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = height - ratio * (height - 20);
          return (
            <line
              key={ratio}
              x1={16}
              x2={width - 16}
              y1={y}
              y2={y}
              className="stroke-border"
              strokeDasharray="3 3"
              strokeWidth={1}
            />
          );
        })}

        {data.map((d, idx) => {
          const barH = Math.max(4, (d.value / maxVal) * (height - 28));
          const x = 24 + idx * (barWidth + gap);
          const y = height - barH;
          const display = valueFormatter
            ? valueFormatter(d.value)
            : d.value.toLocaleString();
          return (
            <g key={d.label}>
              <rect
                x={x}
                y={y}
                width={barWidth}
                height={barH}
                rx={6}
                className={`${barColorClass} transition-opacity hover:opacity-85`}
              />
              <text
                x={x + barWidth / 2}
                y={y - 6}
                textAnchor="middle"
                className="fill-muted-foreground text-[10px] font-medium"
              >
                {display}
              </text>
              <text
                x={x + barWidth / 2}
                y={height + 16}
                textAnchor="middle"
                className="fill-foreground text-[10px] font-medium"
              >
                {d.label.length > 10 ? `${d.label.slice(0, 9)}…` : d.label}
              </text>
              {d.subLabel && (
                <text
                  x={x + barWidth / 2}
                  y={height + 30}
                  textAnchor="middle"
                  className="fill-muted-foreground text-[9px]"
                >
                  {d.subLabel}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function ForecastLineChartSvg({
  points,
  valueFormatter,
}: {
  points: ForecastPoint[];
  valueFormatter: (v: number) => string;
}) {
  if (points.length === 0) return null;
  const width = 640;
  const height = 220;
  const padL = 20;
  const padR = 20;
  const padT = 20;
  const padB = 34;

  const allVals = points.flatMap((p) =>
    [p.actualUsd ?? 0, p.projectedUsd, p.upperBoundUsd].filter((v) => v > 0),
  );
  const maxVal = Math.max(...allVals, 1) * 1.1;

  const xPos = (i: number) =>
    padL +
    (i / Math.max(points.length - 1, 1)) * (width - padL - padR);
  const yPos = (v: number) =>
    height - padB - (v / maxVal) * (height - padT - padB);

  const actualCoords = points
    .map((p, i) =>
      p.actualUsd !== null ? `${xPos(i)},${yPos(p.actualUsd)}` : null,
    )
    .filter(Boolean)
    .join(" ");

  const projCoords = points
    .map((p, i) => `${xPos(i)},${yPos(p.projectedUsd)}`)
    .join(" ");

  const bandTop = points.map((p, i) => `${xPos(i)},${yPos(p.upperBoundUsd)}`);
  const bandBottom = [...points]
    .reverse()
    .map((p, i) => `${xPos(points.length - 1 - i)},${yPos(p.lowerBoundUsd)}`);
  const bandPolygon = [...bandTop, ...bandBottom].join(" ");

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-60 min-w-[460px]"
        role="img"
        aria-label="Sales forecast chart"
      >
        {[0.25, 0.5, 0.75, 1].map((r) => {
          const y = height - padB - r * (height - padT - padB);
          return (
            <line
              key={r}
              x1={padL}
              x2={width - padR}
              y1={y}
              y2={y}
              className="stroke-border"
              strokeDasharray="3 3"
              strokeWidth={1}
            />
          );
        })}

        <polygon
          points={bandPolygon}
          className="fill-indigo-500/10"
        />

        <polyline
          fill="none"
          strokeWidth={2}
          strokeDasharray="5 4"
          className="stroke-indigo-400"
          points={projCoords}
        />

        {actualCoords && (
          <polyline
            fill="none"
            strokeWidth={2.5}
            className="stroke-emerald-500"
            points={actualCoords}
          />
        )}

        {points.map((p, i) => {
          const x = xPos(i);
          const y = yPos(p.actualUsd ?? p.projectedUsd);
          return (
            <g key={p.period}>
              <circle
                cx={x}
                cy={y}
                r={3.5}
                className={
                  p.actualUsd !== null ? "fill-emerald-500" : "fill-indigo-400"
                }
              />
              <text
                x={x}
                y={height - 10}
                textAnchor="middle"
                className="fill-muted-foreground text-[9px]"
              >
                {p.period.replace(" (Proj)", "*")}
              </text>
              {(i === 0 ||
                i === points.length - 1 ||
                p.actualUsd === null) && (
                <text
                  x={x}
                  y={y - 8}
                  textAnchor="middle"
                  className="fill-foreground text-[9px] font-medium"
                >
                  {valueFormatter(p.actualUsd ?? p.projectedUsd)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
