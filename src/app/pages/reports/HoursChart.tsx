import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatDuration } from "@/i18n";
import { useI18n } from "@/i18n/useI18n";
import { chartDays, labelIndexes, niceMax, smoothPath, type ChartDay } from "@/lib/chart";
import { formatDayShort } from "@/lib/datetime";
import type { HoursVisit } from "@/lib/hours";
import { cn } from "@/lib/utils";

const W = 1000;
const H = 220;

/**
 * Hours worked in the period, adding up day by day, against the hours
 * planned (dashed). Point at a day, or use the arrow keys, to read it.
 */
export function HoursChart({ visits, from, to, today, now }: { visits: HoursVisit[]; from: string; to: string; today: string; now: Date }) {
  const { t, lang } = useI18n();
  const days = chartDays(visits, from, to, now);
  const [picked, setPicked] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const hintId = useId();
  if (days.length === 0) return null;

  const last = days[days.length - 1]!;
  // The worked line stops at today: later days have nothing to show yet.
  const doneUpTo = days.findLastIndex((d) => d.date <= today);
  const top = niceMax(Math.max(last.plannedSoFar, last.workedSoFar));
  const x = (i: number) => (days.length === 1 ? W / 2 : (i / (days.length - 1)) * W);
  const y = (min: number) => H - (min / top) * H;
  const planned = smoothPath(days.map((d, i) => [x(i), y(d.plannedSoFar)]));
  const worked = doneUpTo >= 0 ? smoothPath(days.slice(0, doneUpTo + 1).map((d, i) => [x(i), y(d.workedSoFar)])) : "";

  const shown: ChartDay | null = picked === null ? null : days[picked]!;
  // Without a picked day the figures are for today (or the period's last day).
  const current = shown ?? days[Math.max(doneUpTo, 0)]!;
  const headline = current.workedSoFar;
  const plannedTo = current.plannedSoFar;
  const share = plannedTo > 0 ? Math.round((headline / plannedTo) * 100) : null;

  function pick(e: PointerEvent<HTMLDivElement>) {
    const r = box.current!.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    setPicked(Math.round(f * (days.length - 1)));
  }

  function keys(e: KeyboardEvent<HTMLDivElement>) {
    const at = picked ?? Math.max(doneUpTo, 0);
    const next =
      e.key === "ArrowLeft" ? at - 1 : e.key === "ArrowRight" ? at + 1 : e.key === "Home" ? 0 : e.key === "End" ? days.length - 1 : e.key === "Escape" ? null : undefined;
    if (next === undefined) return;
    e.preventDefault();
    setPicked(next === null ? null : Math.min(days.length - 1, Math.max(0, next)));
  }

  const yLabels = [top, top / 2, 0];

  return (
    <section aria-labelledby="hours-chart-h" className="overflow-hidden rounded-2xl bg-bg bg-(image:--panel-sheen) px-5 pt-4 pb-3 shadow-group">
      <h2 id="hours-chart-h" className="sr-only">
        {t("reports.chartTitle")}
      </h2>
      <div aria-live="polite" className="min-h-[52px]">
        <p className="m-0 text-[26px] leading-tight font-semibold tracking-[-0.02em] tabular">{formatDuration(headline)}</p>
        <p className="m-0 text-[13px] text-muted tabular">
          <span className="font-semibold text-text">{`${formatDayShort(current.date, lang)} · `}</span>
          {t("reports.chartOfPlanned", { planned: formatDuration(plannedTo) })}
          {share !== null ? <span className={cn("font-semibold", share >= 100 ? "text-success" : "text-accent")}>{` · ${share} %`}</span> : null}
        </p>
      </div>

      <div className="relative mt-3 pr-12">
        <div
          ref={box}
          role="slider"
          tabIndex={0}
          aria-label={t("reports.chartTitle")}
          aria-describedby={hintId}
          aria-valuemin={0}
          aria-valuemax={days.length - 1}
          aria-valuenow={picked ?? Math.max(doneUpTo, 0)}
          aria-valuetext={t("reports.chartDay", {
            date: formatDayShort(current.date, lang),
            worked: formatDuration(current.workedSoFar),
            planned: formatDuration(current.plannedSoFar),
          })}
          onPointerMove={pick}
          onPointerDown={pick}
          onPointerLeave={() => setPicked(null)}
          onKeyDown={keys}
          onBlur={() => setPicked(null)}
          className="relative h-[220px] cursor-crosshair touch-none rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
        >
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
            {yLabels.map((v) => (
              <line key={v} x1={0} x2={W} y1={y(v)} y2={y(v)} className="stroke-line-soft" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            ))}
            <path d={planned} fill="none" className="stroke-muted/70" strokeWidth={1.5} strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />
            {worked ? <path d={worked} fill="none" className="stroke-text" strokeWidth={2.25} strokeLinecap="round" vectorEffect="non-scaling-stroke" /> : null}
            {shown ? (
              <line
                x1={x(picked!)}
                x2={x(picked!)}
                y1={0}
                y2={H}
                className="stroke-text/60"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            ) : null}
          </svg>
          {shown && picked! <= doneUpTo ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-bg bg-text shadow-[0_0_0_4px_rgb(255_255_255/0.12)]"
              style={{ left: `${(x(picked!) / W) * 100}%`, top: `${(y(shown.workedSoFar) / H) * 100}%` }}
            />
          ) : null}
        </div>

        <div aria-hidden="true" className="pointer-events-none absolute top-0 right-0 h-[220px] w-11 text-right text-[11px] text-muted tabular">
          {yLabels.map((v) => (
            <span key={v} className="absolute right-0 -translate-y-1/2" style={{ top: `${(y(v) / H) * 100}%` }}>
              {formatDuration(v)}
            </span>
          ))}
        </div>

        <div aria-hidden="true" className="relative mt-2 h-4 text-[11px] text-muted tabular">
          {labelIndexes(days.length, 6).map((i) => (
            <span
              key={i}
              className={cn("absolute whitespace-nowrap", i === 0 ? "" : i === days.length - 1 ? "-translate-x-full" : "-translate-x-1/2")}
              style={{ left: `${(x(i) / W) * 100}%` }}
            >
              {formatDayShort(days[i]!.date, lang)}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px] text-muted">
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="h-0.5 w-5 rounded-full bg-text" />
          {t("reports.chartWorked")}
        </span>
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="w-5 border-t-[1.5px] border-dashed border-muted" />
          {t("reports.chartPlanned")}
        </span>
        <span id={hintId} className="ml-auto">
          {t("reports.chartHint")}
        </span>
      </div>
    </section>
  );
}
