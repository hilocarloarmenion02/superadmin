import { AlertTriangle, CheckCircle2, Info } from "lucide-react";

export type VerdictLevel = "good" | "watch" | "bad";

export function AnalyticsVerdict({
  level,
  headline,
  detail,
}: {
  level: VerdictLevel;
  headline: string;
  detail: string;
}) {
  const styles =
    level === "bad"
      ? "border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200"
      : level === "watch"
        ? "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200"
        : "border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200";

  const pillStyles =
    level === "bad"
      ? "bg-rose-600 text-white"
      : level === "watch"
        ? "bg-amber-600 text-white"
        : "bg-emerald-600 text-white";

  const Icon =
    level === "bad"
      ? AlertTriangle
      : level === "watch"
        ? Info
        : CheckCircle2;

  return (
    <div
      className={`rounded-md border px-3 py-2 text-xs flex items-start gap-2.5 ${styles}`}
    >
      <Icon className="h-4 w-4 shrink-0 mt-0.5" />
      <div className="space-y-0.5 leading-snug">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide select-none ${pillStyles}`}
          >
            {level === "bad"
              ? "Problem / Risk"
              : level === "watch"
                ? "Needs Attention"
                : "Healthy"}
          </span>
          <span className="font-semibold">{headline}</span>
        </div>
        <p className="opacity-90 text-[11px]">{detail}</p>
      </div>
    </div>
  );
}
