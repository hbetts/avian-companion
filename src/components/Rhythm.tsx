"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { Rhythm as RhythmData } from "@/lib/model";

/** Light smoothing across neighbouring buckets so the curve reads as a rhythm, not a histogram. */
function smooth(v: number[], k = [0.06, 0.24, 0.4, 0.24, 0.06]): number[] {
  const half = (k.length - 1) / 2;
  return v.map((_, i) => k.reduce((s, w, j) => s + w * (v[i + j - half] ?? 0), 0));
}

/** Monotone cubic path through points, so the line never dips below the data. */
function monotonePath(pts: { x: number; y: number }[]): string {
  if (pts.length < 2) return "";
  const n = pts.length;
  const dx: number[] = [], dy: number[] = [], m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1].x - pts[i].x);
    dy.push(pts[i + 1].y - pts[i].y);
    m.push(dy[i] / dx[i]);
  }
  const t: number[] = [m[0]];
  for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2);
  t.push(m[n - 2]);
  let d = `M${pts[0].x.toFixed(2)},${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const c1x = pts[i].x + dx[i] / 3, c1y = pts[i].y + (t[i] * dx[i]) / 3;
    const c2x = pts[i + 1].x - dx[i] / 3, c2y = pts[i + 1].y - (t[i + 1] * dx[i]) / 3;
    d += ` C${c1x.toFixed(2)},${c1y.toFixed(2)} ${c2x.toFixed(2)},${c2y.toFixed(2)} ${pts[i + 1].x.toFixed(2)},${pts[i + 1].y.toFixed(2)}`;
  }
  return d;
}

const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/**
 * Today's detections through the day as a solid line up to now, over the
 * last week's average as a dashed line. A marker sits at the current time.
 * Drawn at the box's real width, so its labels stay readable on a phone.
 */
export function Rhythm({ data, height = 190 }: { data: RhythmData; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const [W, setW] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const clearTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const id = useId();

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  useEffect(() => () => clearTimeout(clearTimer.current), []);

  const B = data.buckets;
  const perHour = 60 / (1440 / B); // buckets per hour, to express values as calls per hour
  const today = smooth(data.today).map((v) => v * perHour);
  const week = smooth(data.week).map((v) => v * perHour);
  const rawToday = data.today.map((v) => v * perHour);
  const rawWeek = data.week.map((v) => v * perHour);

  const padL = 30, padR = 12, padT = 14, padB = 26;
  const plotW = Math.max(1, W - padL - padR), plotH = height - padT - padB;
  const max = Math.max(1, ...today, ...week) * 1.1;
  const xOf = (i: number) => padL + ((i + 0.5) / B) * plotW;
  const yOf = (v: number) => padT + plotH - (v / max) * plotH;
  const nowX = padL + (data.nowMinute / 1440) * plotW;
  const nowBucket = Math.min(B - 1, Math.floor(data.nowMinute / (1440 / B)));

  const weekPts = week.map((v, i) => ({ x: xOf(i), y: yOf(v) }));
  const todayPts = today.slice(0, nowBucket + 1).map((v, i) => ({ x: xOf(i), y: yOf(v) }));
  // carry the line on to the current minute, unless that is where the last point already sits (a zero-width step is 0/0)
  if (todayPts.length && nowX > todayPts[todayPts.length - 1].x + 0.5) todayPts.push({ x: nowX, y: yOf(today[nowBucket]) });
  const nowY = yOf(today[nowBucket]);

  // a handful of round gridlines
  const step = max > 40 ? 20 : max > 16 ? 10 : max > 8 ? 5 : max > 4 ? 3 : 1;
  const grid: number[] = [];
  for (let v = step; v < max; v += step) grid.push(v);

  const empty = rawToday.every((v) => v === 0) && rawWeek.every((v) => v === 0);
  const hx = hover === null ? null : xOf(hover);
  const badgeLeft = nowX > W - 96; // near the end of the day the "now" badge sits left of the marker

  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left - padL) / plotW) * B - 0.5);
    setHover(i >= 0 && i < B ? i : null);
    clearTimeout(clearTimer.current);
    // a finger has no "leave": let the reading linger a few seconds instead
    if (e.pointerType !== "mouse") clearTimer.current = setTimeout(() => setHover(null), 4000);
  };

  return (
    <figure className="m-0 select-none">
      <div ref={box} className="relative" style={{ height }}>
        {W > 0 && (
          <svg
            viewBox={`0 0 ${W} ${height}`}
            width={W}
            height={height}
            className="block"
            style={{ touchAction: "pan-y" }}
            role="img"
            aria-labelledby={id}
            onPointerDown={pick}
            onPointerMove={pick}
            onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
          >
            <title id={id}>{`Calls per hour through today, over the usual for the last 7 days. Now ${Math.round(today[nowBucket])} an hour.`}</title>
            {grid.map((v) => (
              <g key={v}>
                <line x1={padL} x2={W - padR} y1={yOf(v)} y2={yOf(v)} stroke="var(--hairline)" strokeWidth={1} />
                <text x={padL - 6} y={yOf(v) + 4} fontSize={12} textAnchor="end" fill="var(--ink-soft)" className="tabular-nums">{v}</text>
              </g>
            ))}
            <line x1={padL} x2={W - padR} y1={yOf(0)} y2={yOf(0)} stroke="var(--hairline)" strokeWidth={1} />
            <path d={monotonePath(weekPts)} fill="none" stroke="var(--ink-soft)" strokeWidth={1.5} strokeDasharray="5 4" strokeLinecap="round" opacity={0.9} />
            {todayPts.length > 1 && (
              <>
                <path d={`${monotonePath(todayPts)} L${nowX.toFixed(2)},${yOf(0)} L${todayPts[0].x.toFixed(2)},${yOf(0)} Z`} fill="var(--ink)" opacity={0.05} />
                <path d={monotonePath(todayPts)} fill="none" stroke="var(--ink)" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
              </>
            )}
            {/* the rest of today, faintly, so the line visibly has somewhere to go */}
            <line x1={nowX} x2={W - padR} y1={yOf(0)} y2={yOf(0)} stroke="var(--ink-soft)" strokeWidth={1} strokeDasharray="1 4" opacity={0.6} />
            {hx !== null && hover !== null && (
              <>
                <line x1={hx} x2={hx} y1={padT} y2={yOf(0)} stroke="var(--ink-soft)" strokeWidth={1} opacity={0.5} />
                <circle cx={hx} cy={yOf(week[hover])} r={3.5} fill="var(--paper)" stroke="var(--ink-soft)" strokeWidth={1.5} />
                {hover <= nowBucket && <circle cx={hx} cy={yOf(today[hover])} r={4} fill="var(--ink)" />}
              </>
            )}
            <circle cx={nowX} cy={nowY} r={5} fill="var(--paper)" stroke="var(--ink)" strokeWidth={2} />
            <text x={nowX} y={height - 6} fontSize={12} fontWeight={600} textAnchor="middle" fill="var(--ink)" className="tabular-nums">{hhmm(data.nowMinute)}</text>
            {/* every 6 hours where there's room, every 12 on the narrowest phones */}
            {[0, 6, 12, 18].filter((h) => plotW / 4 >= 56 || h % 12 === 0).map((h) => {
              const x = padL + (h / 24) * plotW;
              return (
                <text key={h} x={x} y={height - 6} fontSize={12} textAnchor={h === 0 ? "start" : "middle"} fill="var(--ink-soft)" className="tabular-nums" opacity={Math.abs(x - nowX) < 44 ? 0 : 1}>
                  {hhmm(h * 60)}
                </text>
              );
            })}
            <text x={W - padR} y={height - 6} fontSize={12} textAnchor="end" fill="var(--ink-soft)" className="tabular-nums" opacity={W - padR - nowX < 48 ? 0 : 1}>24:00</text>
          </svg>
        )}
        {W > 0 && hover === null && !empty && (
          <div
            className="absolute text-xs px-2 py-0.5 rounded-full tabular-nums pointer-events-none whitespace-nowrap"
            style={{
              left: nowX,
              top: Math.max(12, Math.min(height - 40, nowY)),
              transform: badgeLeft ? "translate(calc(-100% - 12px), -50%)" : "translate(12px, -50%)",
              background: "var(--ink)",
              color: "var(--paper)",
            }}
          >
            {Math.round(today[nowBucket])}/hr now
          </div>
        )}
        {empty && (
          <div className="absolute inset-0 flex items-center justify-center text-sm" style={{ color: "var(--ink-soft)" }}>
            Nothing heard yet today
          </div>
        )}
      </div>
      {/* the key, or the reading under the finger / pointer: one line, so nothing jumps */}
      <figcaption className="flex items-center gap-4 mt-2 h-5 text-[13px] tabular-nums whitespace-nowrap overflow-hidden" style={{ color: "var(--muted)" }}>
        {hover === null ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <svg width="18" height="4" aria-hidden><line x1="1" x2="17" y1="2" y2="2" stroke="var(--ink)" strokeWidth="2.2" strokeLinecap="round" /></svg>
              Today
            </span>
            <span className="inline-flex items-center gap-1.5">
              <svg width="18" height="4" aria-hidden><line x1="1" x2="17" y1="2" y2="2" stroke="var(--ink-soft)" strokeWidth="1.5" strokeDasharray="4 3" /></svg>
              Usual (last 7 days)
            </span>
          </>
        ) : (
          <span style={{ color: "var(--ink)" }}>
            {hhmm(hover * (1440 / B))} · today {hover <= nowBucket ? Math.round(rawToday[hover]) : "–"} · usually {rawWeek[hover].toFixed(1)}
            <span style={{ color: "var(--muted)" }}> calls/hr</span>
          </span>
        )}
      </figcaption>
    </figure>
  );
}
