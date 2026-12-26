import { useEffect, useId, useRef, useState } from "react";
import { fmtDate } from "../lib/format";

interface Point {
  date: string;
  value: number;
}

/**
 * A small responsive line chart (SVG). Draws an optional dashed goal line and
 * labels the first and last values.
 */
export function LineChart({ points, unit = "", goal, height = 200, label }: { points: Point[]; unit?: string; goal?: number | null; height?: number; label: string }) {
  const gradId = useId();
  // Draw at the real pixel width so labels stay the same size at any width.
  const box = useRef<HTMLElement>(null);
  const [W, setW] = useState(600);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [points.length === 0]);
  if (points.length === 0) return <p className="empty">Nothing to chart yet.</p>;
  const H = height;
  const pad = { l: 44, r: 16, t: 14, b: 26 };
  const values = points.map((p) => p.value).concat(goal != null ? [goal] : []);
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const span = max - min;
  min -= span * 0.12;
  max += span * 0.12;
  const t0 = new Date(`${points[0].date}T12:00:00`).getTime();
  const t1 = new Date(`${points[points.length - 1].date}T12:00:00`).getTime();
  const x = (d: string) => {
    if (t1 === t0) return pad.l + (W - pad.l - pad.r) / 2;
    return pad.l + ((new Date(`${d}T12:00:00`).getTime() - t0) / (t1 - t0)) * (W - pad.l - pad.r);
  };
  const y = (v: number) => pad.t + (1 - (v - min) / (max - min)) * (H - pad.t - pad.b);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const area = `${line} L${x(points[points.length - 1].date).toFixed(1)},${H - pad.b} L${x(points[0].date).toFixed(1)},${H - pad.b} Z`;
  const ticks = [max - (max - min) * 0.12, (max + min) / 2, min + (max - min) * 0.12];
  const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1));
  const first = points[0];
  const last = points[points.length - 1];

  return (
    <figure className="chart" ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={`${label}: ${fmt(first.value)}${unit} on ${fmtDate(first.date)} to ${fmt(last.value)}${unit} on ${fmtDate(last.date)}`}>
        <defs>
          <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="chart-grid" />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="chart-tick">{fmt(t)}</text>
          </g>
        ))}
        {goal != null && (
          <g>
            <line x1={pad.l} x2={W - pad.r} y1={y(goal)} y2={y(goal)} className="chart-goal" />
            <text x={W - pad.r} y={y(goal) - 6} textAnchor="end" className="chart-goal-label">Goal {fmt(goal)}{unit}</text>
          </g>
        )}
        {points.length > 1 && <path d={area} fill={`url(#${gradId})`} />}
        <path d={line} className="chart-line" />
        {points.map((p) => (
          <circle key={p.date + p.value} cx={x(p.date)} cy={y(p.value)} r={points.length > 30 ? 2 : 3.5} className="chart-dot">
            <title>{`${fmtDate(p.date)}: ${fmt(p.value)}${unit}`}</title>
          </circle>
        ))}
        <text x={pad.l} y={H - 6} className="chart-tick">{fmtDate(first.date, { month: "short", day: "numeric" })}</text>
        {points.length > 1 && <text x={W - pad.r} y={H - 6} textAnchor="end" className="chart-tick">{fmtDate(last.date, { month: "short", day: "numeric" })}</text>}
      </svg>
    </figure>
  );
}

/** A 1–10 rating as a bar. */
export function RatingBar({ label, value, lowerIsBetter }: { label: string; value: number; lowerIsBetter?: boolean }) {
  const good = lowerIsBetter ? value <= 4 : value >= 7;
  const bad = lowerIsBetter ? value >= 8 : value <= 3;
  return (
    <div className="rating-row">
      <span className="rating-label">{label}</span>
      <span className="rating-track" aria-hidden="true">
        <span className={`rating-fill ${good ? "is-good" : bad ? "is-bad" : ""}`} style={{ width: `${value * 10}%` }} />
      </span>
      <span className="rating-num">{value}<small>/10</small></span>
    </div>
  );
}
