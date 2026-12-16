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
              <title>
                {d.label}: {display}
              </title>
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
  const padL = 56;
  const padR = 38;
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
        {[0, 0.5, 1].map((r) => {
          const y = height - padB - r * (height - padT - padB);
          return (
            <g key={r}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                className="stroke-border"
                strokeDasharray="3 3"
                strokeWidth={1}
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-muted-foreground text-[9px] font-mono"
              >
                {valueFormatter(maxVal * r)}
              </text>
            </g>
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
          const step = points.length > 10 ? 3 : points.length > 6 ? 2 : 1;
          const showLabel =
            i === 0 ||
            i === points.length - 1 ||
            (i < points.length - 2 && i % step === 0);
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
              {showLabel && (
                <text
                  x={x}
                  y={height - 10}
                  textAnchor={i === points.length - 1 ? "end" : "middle"}
                  className="fill-muted-foreground text-[9px]"
                >
                  {p.period.replace(" (Proj)", "*")}
                </text>
              )}
              {(i === 0 ||
                i === points.length - 1 ||
                (p.actualUsd === null && i === points.length - 1)) && (
                <text
                  x={x}
                  y={y - 8}
                  textAnchor={i === points.length - 1 ? "end" : i === 0 ? "start" : "middle"}
                  className="fill-foreground text-[9px] font-medium"
                >
                  {valueFormatter(p.actualUsd ?? p.projectedUsd)}
                </text>
              )}
              <title>
                {p.period}: {valueFormatter(p.actualUsd ?? p.projectedUsd)}
              </title>
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 bg-emerald-500 rounded-full" />
          Solid Green Line = Actual Monthly Sales
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-indigo-500" />
          Dashed Blue Line = Trend &amp; Next 3 Months (*)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-3 rounded-xs bg-indigo-500/20" />
          Shaded Band = Expected Forecast Range
        </span>
      </div>
    </div>
  );
}

export function HorizontalRankBarSvg({
  data,
  valueFormatter,
  barColorClass = "bg-indigo-500",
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

  return (
    <div className="space-y-2.5">
      {data.map((item, idx) => {
        const pct = Math.max(2, Math.round((item.value / maxVal) * 100));
        const formatted = valueFormatter
          ? valueFormatter(item.value)
          : item.value.toLocaleString();
        return (
          <div key={`${item.label}-${idx}`} className="space-y-1 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="truncate font-medium">
                <span className="text-muted-foreground mr-1.5 font-mono">
                  #{idx + 1}
                </span>
                {item.label}
                {item.subLabel && (
                  <span className="ml-1.5 text-[10px] text-muted-foreground font-normal">
                    ({item.subLabel})
                  </span>
                )}
              </div>
              <span className="font-mono font-semibold shrink-0">
                {formatted}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
              <div
                className={`h-full rounded-full ${barColorClass}`}
                style={{ width: `${pct}%` }}
                title={`${item.label}: ${formatted}`}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function StackedShareBar({
  segments,
  valueFormatter,
}: {
  segments: { label: string; value: number; colorClass: string }[];
  valueFormatter?: (v: number) => string;
}) {
  const total = segments.reduce((s, seg) => s + Math.max(0, seg.value), 0);
  if (total <= 0) {
    return (
      <div className="text-xs text-muted-foreground">
        No data recorded yet.
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="h-3 w-full rounded-full overflow-hidden flex bg-muted">
        {segments.map((seg) => {
          const pct = (Math.max(0, seg.value) / total) * 100;
          if (pct <= 0) return null;
          return (
            <div
              key={seg.label}
              className={seg.colorClass}
              style={{ width: `${pct.toFixed(1)}%` }}
              title={`${seg.label}: ${pct.toFixed(1)}%`}
            />
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
        {segments.map((seg) => {
          const pct = ((Math.max(0, seg.value) / total) * 100).toFixed(1);
          const display = valueFormatter
            ? valueFormatter(seg.value)
            : seg.value.toLocaleString();
          return (
            <div key={seg.label} className="flex items-center gap-1.5">
              <span className={`h-2.5 w-2.5 rounded-sm ${seg.colorClass}`} />
              <span className="text-muted-foreground">{seg.label}:</span>
              <span className="font-medium">{display}</span>
              <span className="text-muted-foreground">({pct}%)</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const PIE_HEX_PALETTE = [
  "#6366f1",
  "#10b981",
  "#f59e0b",
  "#06b6d4",
  "#ec4899",
  "#64748b",
];

export function DonutPieChartSvg({
  slices,
  centerLabel,
  centerValue,
  valueFormatter,
  itemHeading = "Category",
  amountHeading = "Sales",
}: {
  slices: {
    label: string;
    value: number;
    sharePct: number;
    level?: "good" | "watch" | "bad";
  }[];
  centerLabel: string;
  centerValue: string;
  valueFormatter: (v: number) => string;
  itemHeading?: string;
  amountHeading?: string;
}) {
  const total = slices.reduce((s, x) => s + Math.max(0, x.value), 0);
  if (total <= 0 || slices.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground">
        No sales breakdown data yet.
      </div>
    );
  }

  const r = 56;
  const cx = 76;
  const cy = 76;
  const circ = 2 * Math.PI * r;
  let cumPct = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4">
      <svg viewBox="0 0 152 152" className="w-36 h-36 shrink-0" role="img" aria-label="Revenue share pie chart">
        {slices.map((sl, idx) => {
          const pct = Math.max(0, sl.value) / total;
          const dash = pct * circ;
          const offset = -cumPct * circ;
          cumPct += pct;
          const stroke = PIE_HEX_PALETTE[idx % PIE_HEX_PALETTE.length];
          return (
            <circle
              key={sl.label}
              cx={cx}
              cy={cy}
              r={r}
              fill="transparent"
              stroke={stroke}
              strokeWidth={22}
              strokeDasharray={`${dash} ${circ - dash}`}
              strokeDashoffset={offset}
              transform={`rotate(-90 ${cx} ${cy})`}
            >
              <title>
                {sl.label}: {valueFormatter(sl.value)} ({sl.sharePct}%)
              </title>
            </circle>
          );
        })}
        <text
          x={cx}
          y={cy - 4}
          textAnchor="middle"
          className="fill-muted-foreground text-[9px]"
        >
          {centerLabel}
        </text>
        <text
          x={cx}
          y={cy + 11}
          textAnchor="middle"
          className="fill-foreground text-[11px] font-bold"
        >
          {centerValue}
        </text>
      </svg>

      <div className="flex-1 w-full space-y-1.5 text-xs">
        <div className="flex items-center justify-between gap-2 border-b pb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          <span>{itemHeading}</span>
          <span>Share % • {amountHeading}</span>
        </div>
        {slices.map((sl, idx) => {
          const numColor =
            sl.level === "good"
              ? "text-emerald-600 dark:text-emerald-400"
              : sl.level === "watch"
                ? "text-amber-600 dark:text-amber-400"
                : sl.level === "bad"
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-foreground";
          return (
            <div
              key={sl.label}
              className="flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-sm shrink-0"
                  style={{
                    backgroundColor:
                      PIE_HEX_PALETTE[idx % PIE_HEX_PALETTE.length],
                  }}
                />
                <span className="truncate font-medium" title={sl.label}>
                  {sl.label}
                </span>
              </div>
              <div className="shrink-0 font-mono text-[11px] text-muted-foreground">
                <strong className={numColor}>{sl.sharePct}</strong>
                <span className="text-foreground">%</span> •{" "}
                {valueFormatter(sl.value)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function WaterfallBridgeSvg({
  steps,
  valueFormatter,
  grossBase,
}: {
  steps: {
    label: string;
    amount: number;
    kind: "start" | "minus" | "end";
  }[];
  valueFormatter: (v: number) => string;
  grossBase?: number;
}) {
  if (steps.length === 0) return null;
  const maxVal = Math.max(...steps.map((s) => Math.abs(s.amount)), 1);
  const revBase =
    grossBase && grossBase > 0
      ? grossBase
      : Math.max(steps.find((s) => s.kind === "start")?.amount ?? 0, 1);

  return (
    <div className="space-y-2.5 text-xs">
      {steps.map((st) => {
        const pct = Math.max(3, Math.round((Math.abs(st.amount) / maxVal) * 100));
        const revSharePct = ((Math.abs(st.amount) / revBase) * 100).toFixed(1);
        const revShareNum = Number(revSharePct);
        const barColor =
          st.kind === "start"
            ? "bg-indigo-500"
            : st.kind === "minus"
              ? "bg-rose-500/80"
              : st.amount >= 0
                ? "bg-emerald-500"
                : "bg-rose-600";
        const valColor =
          st.kind === "minus"
            ? "text-rose-600 dark:text-rose-400"
            : st.kind === "end"
              ? st.amount >= 0
                ? revShareNum >= 20
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-amber-600 dark:text-amber-400"
                : "text-rose-600 dark:text-rose-400"
              : "";
        return (
          <div key={st.label} className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">{st.label}</span>
              <span className="font-mono font-semibold">
                <span className={valColor}>
                  {st.kind === "minus" ? "−" : st.kind === "end" && st.amount < 0 ? "−" : ""}
                  {valueFormatter(Math.abs(st.amount))}
                </span>
                <span className="ml-1.5 text-[10px] font-normal text-muted-foreground">
                  (<span className={`font-semibold ${valColor || "text-foreground"}`}>{revSharePct}</span>% of sales)
                </span>
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
              <div
                className={`h-full rounded-full ${barColor}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function TrajectoryLineChartSvg({
  points,
  unitSuffix = "%",
  strokeClass = "stroke-indigo-500",
}: {
  points: { label: string; value: number }[];
  unitSuffix?: string;
  strokeClass?: string;
}) {
  if (points.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground">
        No monthly trajectory available yet.
      </div>
    );
  }
  const width = 520;
  const height = 185;
  const padL = 42;
  const padR = 24;
  const padT = 18;
  const padB = 32;
  const minVal = Math.min(...points.map((p) => p.value), 0);
  const maxVal = Math.max(...points.map((p) => p.value), 100);
  const span = Math.max(maxVal - minVal, 1);

  const xPos = (i: number) =>
    padL + (i / Math.max(points.length - 1, 1)) * (width - padL - padR);
  const yPos = (v: number) =>
    height - padB - ((v - minVal) / span) * (height - padT - padB);
  const coords = points.map((p, i) => `${xPos(i)},${yPos(p.value)}`).join(" ");
  const step = points.length > 8 ? 3 : points.length > 5 ? 2 : 1;

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-48 min-w-[320px]">
        {[0, 0.5, 1].map((r) => {
          const y = height - padB - r * (height - padT - padB);
          const tickVal = Math.round(minVal + span * r);
          return (
            <g key={r}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                className="stroke-border"
                strokeDasharray="3 3"
                strokeWidth={1}
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-muted-foreground text-[9px] font-mono"
              >
                {tickVal}
                {unitSuffix}
              </text>
            </g>
          );
        })}
        <polyline fill="none" strokeWidth={2.5} className={strokeClass} points={coords} />
        {points.map((p, i) => {
          const x = xPos(i);
          const y = yPos(p.value);
          const showLabel = i === 0 || i === points.length - 1 || i % step === 0;
          return (
            <g key={p.label}>
              <circle cx={x} cy={y} r={3.5} className="fill-indigo-500" />
              {showLabel && (
                <text
                  x={x}
                  y={height - 8}
                  textAnchor="middle"
                  className="fill-muted-foreground text-[9px]"
                >
                  {p.label}
                </text>
              )}
              {(i === 0 || i === points.length - 1) && (
                <text
                  x={x}
                  y={y - 7}
                  textAnchor="middle"
                  className="fill-foreground text-[9px] font-semibold"
                >
                  {p.value}
                  {unitSuffix}
                </text>
              )}
              <title>
                {p.label}: {p.value}
                {unitSuffix}
              </title>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function MultiOrgLineChartSvg({
  data,
  valueFormatter,
}: {
  data: {
    month: string;
    merchUsd: number;
    mangaUsd: number;
    animeUsd: number;
  }[];
  valueFormatter?: (v: number) => string;
}) {
  if (!data || data.length === 0) {
    return (
      <div className="text-xs text-muted-foreground py-8 text-center">
        No monthly division history available yet.
      </div>
    );
  }

  const fmt = (v: number) =>
    valueFormatter ? valueFormatter(v) : v.toLocaleString();

  const width = 560;
  const height = 225;
  const padL = 62;
  const padR = 18;
  const padT = 18;
  const padB = 34;

  const maxVal = Math.max(
    ...data.flatMap((d) => [d.merchUsd, d.mangaUsd, d.animeUsd]),
    1,
  );
  const xPos = (i: number) =>
    padL + (i / Math.max(data.length - 1, 1)) * (width - padL - padR);
  const yPos = (v: number) =>
    height - padB - (Math.max(0, v) / maxVal) * (height - padT - padB);

  const merchCoords = data.map((d, i) => `${xPos(i)},${yPos(d.merchUsd)}`).join(" ");
  const mangaCoords = data.map((d, i) => `${xPos(i)},${yPos(d.mangaUsd)}`).join(" ");
  const animeCoords = data.map((d, i) => `${xPos(i)},${yPos(d.animeUsd)}`).join(" ");

  const step = data.length > 10 ? 4 : data.length > 6 ? 2 : 1;
  const last = data[data.length - 1];
  const avgMerch =
    data.reduce((s, d) => s + d.merchUsd, 0) / Math.max(data.length, 1);
  const avgManga =
    data.reduce((s, d) => s + d.mangaUsd, 0) / Math.max(data.length, 1);
  const avgAnime =
    data.reduce((s, d) => s + d.animeUsd, 0) / Math.max(data.length, 1);

  return (
    <div className="w-full space-y-2.5 overflow-x-auto">
      <div className="grid grid-cols-3 gap-2 text-[11px]">
        <div className="rounded-md border px-2 py-1.5">
          <div className="text-muted-foreground">Merch avg/mo</div>
          <div className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
            {fmt(avgMerch)}
          </div>
        </div>
        <div className="rounded-md border px-2 py-1.5">
          <div className="text-muted-foreground">Manga avg/mo</div>
          <div className="font-mono font-semibold text-amber-600 dark:text-amber-400">
            {fmt(avgManga)}
          </div>
        </div>
        <div className="rounded-md border px-2 py-1.5">
          <div className="text-muted-foreground">Anime avg/mo</div>
          <div className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
            {fmt(avgAnime)}
          </div>
        </div>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-56 min-w-[440px]"
        role="img"
        aria-label="3-line revenue comparison across Merchandise, Manga, and Anime"
      >
        {[0, 0.5, 1].map((r) => {
          const y = height - padB - r * (height - padT - padB);
          const v = maxVal * r;
          return (
            <g key={r}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                className="stroke-border"
                strokeDasharray="3 3"
                strokeWidth={1}
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-muted-foreground text-[9px]"
              >
                {fmt(v)}
              </text>
            </g>
          );
        })}

        <polyline
          fill="none"
          strokeWidth={2.5}
          className="stroke-emerald-500"
          points={merchCoords}
        />
        <polyline
          fill="none"
          strokeWidth={2.5}
          className="stroke-amber-500"
          points={mangaCoords}
        />
        <polyline
          fill="none"
          strokeWidth={2}
          className="stroke-indigo-500"
          points={animeCoords}
        />

        {data.map((d, i) => {
          const x = xPos(i);
          const showLabel = i === 0 || i === data.length - 1 || i % step === 0;
          return (
            <g key={d.month}>
              <circle cx={x} cy={yPos(d.merchUsd)} r={3} className="fill-emerald-500" />
              <circle cx={x} cy={yPos(d.mangaUsd)} r={3} className="fill-amber-500" />
              <circle cx={x} cy={yPos(d.animeUsd)} r={2.5} className="fill-indigo-500" />
              {showLabel && (
                <text
                  x={x}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-muted-foreground text-[9px]"
                >
                  {d.month}
                </text>
              )}
              <title>
                {`${d.month}\nMerchandise: ${fmt(d.merchUsd)}\nManga & LN: ${fmt(d.mangaUsd)}\nAnime: ${fmt(d.animeUsd)}`}
              </title>
            </g>
          );
        })}
      </svg>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
          <strong className="text-foreground">Merchandise</strong> (Latest:{" "}
          {fmt(last?.merchUsd ?? 0)})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full bg-amber-500" />
          <strong className="text-foreground">Manga &amp; LN</strong> (Latest:{" "}
          {fmt(last?.mangaUsd ?? 0)})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full bg-indigo-500" />
          <strong className="text-foreground">Anime</strong> (Latest:{" "}
          {fmt(last?.animeUsd ?? 0)})
        </span>
      </div>
    </div>
  );
}
