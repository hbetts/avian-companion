"use client";
import { useEffect, useId, useRef, useState } from "react";

/**
 * A small single-series bar chart: thin ink bars with a 2px gap and rounded
 * data-ends, recessive baseline, hover tooltip. One series, so no legend.
 */
export function Bars({
  values,
  labels,
  tickEvery = 6,
  height = 96,
  ariaLabel,
  format = (v: number) => v.toLocaleString(),
}: {
  values: number[];
  labels: string[];
  tickEvery?: number;
  height?: number;
  ariaLabel: string;
  format?: (v: number) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const id = useId();
  // a finger has no "leave": after a tap the reading lingers a few seconds
  const enter = (i: number, e: React.PointerEvent) => {
    setHover(i);
    clearTimeout(timer.current);
    if (e.pointerType !== "mouse") timer.current = setTimeout(() => setHover(null), 3000);
  };
  const n = values.length;
  const max = Math.max(1, ...values);
  const W = 100;
  const gap = 0.6;
  const bw = (W - gap * (n - 1)) / n;
  const LABEL_H = 22; // the strip under the bars that holds the axis labels
  const plotH = height - LABEL_H;
  const empty = values.every((v) => v === 0);

  return (
    <figure className="m-0" aria-label={ariaLabel}>
      <div className="relative" style={{ height }}>
        <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className="w-full h-full block" role="img" aria-labelledby={id}>
          <title id={id}>{ariaLabel}</title>
          <line x1={0} x2={W} y1={plotH + 0.5} y2={plotH + 0.5} stroke="var(--hairline)" strokeWidth={0.5} vectorEffect="non-scaling-stroke" />
          {values.map((v, i) => {
            const h = v === 0 ? 0 : Math.max(1.5, (v / max) * (plotH - 6));
            const x = i * (bw + gap);
            const active = hover === i;
            return (
              <g key={i}>
                <rect x={x} y={0} width={bw} height={plotH} fill="transparent" onPointerEnter={(e) => enter(i, e)} onPointerDown={(e) => enter(i, e)} onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)} />
                {v > 0 ? (
                  <rect x={x} y={plotH - h} width={bw} height={h} rx={Math.min(1, bw / 2)} fill={active ? "var(--ink)" : "var(--bar)"} opacity={active ? 1 : 0.85} style={{ pointerEvents: "none" }} />
                ) : (
                  <rect x={x} y={plotH - 1} width={bw} height={1} fill="var(--bar-soft)" style={{ pointerEvents: "none" }} />
                )}
              </g>
            );
          })}
        </svg>
        <div className="absolute inset-x-0 bottom-0 text-[12px] leading-4 tabular-nums" style={{ height: LABEL_H, color: "var(--ink-soft)" }}>
          {labels.map((l, i) => {
            const tick = i % tickEvery === 0;
            // the closing label too, where it's at least half a tick away from the last one
            const end = !tick && i === n - 1 && (n - 1) % tickEvery > tickEvery / 2;
            if (!tick && !end) return null;
            // under its bar, nudged inwards in proportion to how far along it is, so the
            // first and last labels line up with the chart's edges instead of spilling out
            const f = (i + 0.5) / n;
            return (
              <span key={i} className="absolute top-1.5 whitespace-nowrap" style={{ left: `${f * 100}%`, transform: `translateX(-${f * 100}%)` }}>
                {l}
              </span>
            );
          })}
        </div>
        {hover !== null && values[hover] > 0 && (
          <div
            className="absolute -top-1 text-xs px-2 py-1 rounded-md pointer-events-none whitespace-nowrap"
            style={{
              left: `${((hover + 0.5) / n) * 100}%`,
              // nudged inwards like the labels, so it stays inside the chart at either end
              transform: `translate(-${((hover + 0.5) / n) * 100}%, -100%)`,
              background: "var(--ink)",
              color: "var(--paper)",
            }}
          >
            {labels[hover]} · {format(values[hover])}
          </div>
        )}
        {empty && (
          <div className="absolute inset-0 flex items-center justify-center text-sm" style={{ color: "var(--ink-soft)" }}>
            Nothing heard yet
          </div>
        )}
      </div>
    </figure>
  );
}
