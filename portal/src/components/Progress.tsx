import { useMemo, useState } from "react";
import { measurement, series, signed } from "../lib/checkins";
import { MEASUREMENTS, RATINGS, type MetricsLog } from "../types";
import { LineChart } from "./Charts";

type MetricId = "weight" | "bodyFatPct" | "stepsAvg" | "sleepHours" | (typeof MEASUREMENTS)[number]["key"] | `rating:${(typeof RATINGS)[number]["key"]}`;

interface MetricDef {
  id: MetricId;
  label: string;
  unit: string;
  pick: (l: MetricsLog) => number | null | undefined;
}

/** Charts for every metric a client has logged at least twice, with a picker. */
export function ProgressCharts({ logs, goalWeight }: { logs: MetricsLog[]; goalWeight?: number | null }) {
  const unit = logs.find((l) => l.unit)?.unit ?? "lb";
  const defs: MetricDef[] = useMemo(
    () => [
      { id: "weight", label: "Weight", unit, pick: (l) => l.weight },
      ...MEASUREMENTS.map((m) => ({ id: m.key, label: m.label, unit: "in", pick: (l: MetricsLog) => measurement(l, m.key) })),
      { id: "bodyFatPct", label: "Body fat", unit: "%", pick: (l) => l.bodyFatPct },
      { id: "stepsAvg", label: "Steps", unit: "", pick: (l) => l.stepsAvg },
      { id: "sleepHours", label: "Sleep", unit: "h", pick: (l) => l.sleepHours },
      ...RATINGS.map((r) => ({ id: `rating:${r.key}` as MetricId, label: r.label, unit: "/10", pick: (l: MetricsLog) => l.ratings?.[r.key] })),
    ],
    [unit],
  );
  const available = defs.filter((d) => series(logs, d.pick).length >= 1);
  const [id, setId] = useState<MetricId>("weight");
  const current = available.find((d) => d.id === id) ?? available[0];
  if (!current) return <p className="empty">Charts appear after the first check-in.</p>;
  const pts = series(logs, current.pick);
  const change = pts.length > 1 ? pts[pts.length - 1].value - pts[0].value : null;
  return (
    <div className="progress-charts">
      <div className="chip-tabs" role="tablist" aria-label="Metric">
        {available.map((d) => (
          <button key={d.id} type="button" role="tab" aria-selected={d.id === current.id} className={`chip-tab ${d.id === current.id ? "is-active" : ""}`} onClick={() => setId(d.id)}>
            {d.label}
          </button>
        ))}
      </div>
      <div className="chart-head">
        <strong>{current.label}</strong>
        {change != null && (
          <span className="muted small">
            {signed(change)}
            {current.unit} since {new Date(`${pts[0].date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
          </span>
        )}
      </div>
      <LineChart points={pts} unit={current.unit === "/10" ? "" : current.unit} goal={current.id === "weight" ? goalWeight : null} label={current.label} />
    </div>
  );
}
