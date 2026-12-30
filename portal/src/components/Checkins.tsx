import { useEffect, useMemo, useState } from "react";
import { deleteDoc, doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { deleteObject, ref as storageRef } from "firebase/storage";
import { db, storage } from "../firebase";
import { useSignedIn } from "../auth";
import { fmtDate } from "../lib/format";
import { measurement, needsReview, signed } from "../lib/checkins";
import { usePhotoUrl } from "../lib/photos";
import { MEASUREMENTS, POSES, RATINGS, type MetricsLog, type Pose } from "../types";
import { RatingBar } from "./Charts";
import { Feedback } from "./Logs";
import { Button, Empty, Select, useAction } from "./ui";

const SCALE5 = ["", "Very low", "Low", "OK", "Good", "Great"];

/** One progress photo from storage. */
export function ProgressPhoto({ path, alt, onOpen }: { path: string; alt: string; onOpen?: (url: string) => void }) {
  const { url, error } = usePhotoUrl(path);
  if (error) return <div className="photo photo-missing">Photo unavailable</div>;
  if (!url) return <div className="photo photo-loading" aria-label="Loading photo" />;
  const img = <img src={url} alt={alt} loading="lazy" />;
  return onOpen ? (
    <button type="button" className="photo" onClick={() => onOpen(url)} aria-label={`Open ${alt}`}>{img}</button>
  ) : (
    <div className="photo">{img}</div>
  );
}

/** Full-screen photo viewer. */
export function PhotoLightbox({ url, onClose }: { url: string | null; onClose: () => void }) {
  useEffect(() => {
    if (!url) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [url, onClose]);
  if (!url) return null;
  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label="Progress photo" onClick={onClose}>
      <img src={url} alt="Progress photo, full size" />
      <button type="button" className="lightbox-close" onClick={onClose} aria-label="Close">×</button>
    </div>
  );
}

function Delta({ now, before, unit, lowerIsBetter = true }: { now: number | null; before: number | null; unit: string; lowerIsBetter?: boolean }) {
  if (now == null || before == null) return null;
  const d = now - before;
  if (Math.abs(d) < 0.05) return <span className="delta">no change</span>;
  const good = lowerIsBetter ? d < 0 : d > 0;
  return <span className={`delta ${good ? "delta-good" : "delta-bad"}`}>{signed(d)}{unit}</span>;
}

/**
 * A weekly check-in: body stats with change since the previous check-in,
 * ratings, photos, the client's answers and the coach's feedback.
 */
export function CheckinCard({ clientId, log, previous, staff, open: openInitially = false }: { clientId: string; log: MetricsLog; previous?: MetricsLog; staff: boolean; open?: boolean }) {
  const { uid } = useSignedIn();
  const [open, setOpen] = useState(openInitially);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [run, busy] = useAction();
  const unit = log.unit ?? "lb";
  const photos = POSES.filter((p) => log.photos?.[p]);
  const ratings = RATINGS.filter((r) => typeof log.ratings?.[r.key] === "number");
  const measures = MEASUREMENTS.map((m) => ({ ...m, now: measurement(log, m.key), before: previous ? measurement(previous, m.key) : null })).filter((m) => m.now != null);
  const reviewed = !needsReview(log);
  const answers = [
    ["Wins this week", log.wins],
    ["What was hard", log.struggles],
    ["Questions for your coach", log.questions],
    ["Notes", log.notes],
  ].filter(([, v]) => v) as [string, string][];

  return (
    <li className={`log-card checkin-card ${open ? "is-open" : ""}`}>
      <button type="button" className="checkin-head" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <div>
          <div className="log-date">{fmtDate(log.date, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}</div>
          <h3>{log.weekly ? "Weekly check-in" : "Check-in"}</h3>
        </div>
        <div className="checkin-summary">
          {log.weight != null && (
            <span className="checkin-weight">
              {log.weight}<small>{unit}</small> <Delta now={log.weight} before={previous?.weight ?? null} unit={unit} />
            </span>
          )}
          {photos.length > 0 && <span className="chip">{photos.length} photo{photos.length > 1 ? "s" : ""}</span>}
          {log.enteredBy ? <span className="badge badge-muted">Entered by {staff ? (log.enteredByName?.split(" ")[0] || "coach") : "your coach"}</span> : reviewed ? <span className="badge badge-ok">Reviewed</span> : <span className="badge badge-warn">{staff ? "Needs review" : "Awaiting coach"}</span>}
          <span className="chev" aria-hidden="true" />
        </div>
      </button>

      {open && (
        <div className="checkin-body">
          {(measures.length > 0 || log.bodyFatPct != null || log.sleepHours != null || log.stepsAvg != null) && (
            <dl className="stats stats-sm">
              {log.bodyFatPct != null && (
                <div className="stat"><dt>Body fat</dt><dd>{log.bodyFatPct}<small>%</small></dd><Delta now={log.bodyFatPct} before={previous?.bodyFatPct ?? null} unit="%" /></div>
              )}
              {measures.map((m) => (
                <div className="stat" key={m.key}><dt>{m.label}</dt><dd>{m.now}<small>in</small></dd><Delta now={m.now} before={m.before} unit="in" lowerIsBetter={m.key === "waistIn" || m.key === "hipsIn"} /></div>
              ))}
              {log.sleepHours != null && <div className="stat"><dt>Avg sleep</dt><dd>{log.sleepHours}<small>h</small></dd></div>}
              {log.stepsAvg != null && <div className="stat"><dt>Avg steps</dt><dd>{log.stepsAvg.toLocaleString()}</dd></div>}
            </dl>
          )}

          {ratings.length > 0 && (
            <div className="ratings">
              {ratings.map((r) => <RatingBar key={r.key} label={r.label} value={log.ratings![r.key]!} lowerIsBetter={r.lowerIsBetter} />)}
            </div>
          )}
          {/* Older quick check-ins */}
          {(log.energy || log.mood) && !ratings.length ? (
            <p className="small">{[log.energy ? `Energy: ${SCALE5[log.energy]}` : null, log.mood ? `Mood: ${SCALE5[log.mood]}` : null].filter(Boolean).join(" · ")}</p>
          ) : null}

          {photos.length > 0 && (
            <div className="photo-row">
              {photos.map((p) => (
                <figure key={p}>
                  <ProgressPhoto path={log.photos![p]!} alt={`${p} photo, ${fmtDate(log.date)}`} onOpen={setLightbox} />
                  <figcaption>{p}</figcaption>
                </figure>
              ))}
            </div>
          )}

          {answers.length > 0 && (
            <dl className="answers">
              {answers.map(([q, a]) => (
                <div key={q}><dt>{staff && q === "Questions for your coach" ? "Questions for you" : q}</dt><dd className="prose">{a}</dd></div>
              ))}
            </dl>
          )}

          <Feedback clientId={clientId} kind="metrics" log={log} staff={staff} />
          <div className="log-foot">
            {staff && !reviewed && (
              <Button
                size="sm"
                variant="secondary"
                busy={busy}
                onClick={() => run(() => updateDoc(doc(db, "users", clientId, "metrics", log.id), { reviewedBy: uid, reviewedAt: serverTimestamp() }), "Marked as reviewed")}
              >
                Mark reviewed
              </Button>
            )}
            {/* Clients delete their own check-ins; coaches delete ones they entered. */}
            {(staff ? Boolean(log.enteredBy) : !log.enteredBy) && (
              <Button
                size="sm"
                variant="ghost"
                busy={busy}
                onClick={() =>
                  window.confirm("Delete this check-in and its photos?") &&
                  run(async () => {
                    await Promise.all(Object.values(log.photos ?? {}).map((p) => p && deleteObject(storageRef(storage, p)).catch(() => undefined)));
                    await deleteDoc(doc(db, "users", clientId, "metrics", log.id));
                  }, "Check-in deleted")
                }
              >
                Delete
              </Button>
            )}
          </div>
        </div>
      )}
      <PhotoLightbox url={lightbox} onClose={() => setLightbox(null)} />
    </li>
  );
}

/** Check-ins newest first, each compared with the one before it. */
export function CheckinList({ clientId, logs, staff, empty }: { clientId: string; logs: MetricsLog[]; staff: boolean; empty?: string }) {
  if (!logs.length) return <Empty>{empty ?? "No check-ins yet."}</Empty>;
  return (
    <ul className="log-list">
      {logs.map((l, i) => (
        <CheckinCard key={l.id} clientId={clientId} log={l} previous={logs[i + 1]} staff={staff} open={i === 0 && (staff ? needsReview(l) : true)} />
      ))}
    </ul>
  );
}

/** Two check-ins' photos side by side. */
export function PhotoCompare({ logs }: { logs: MetricsLog[] }) {
  const withPhotos = useMemo(() => logs.filter((l) => POSES.some((p) => l.photos?.[p])), [logs]);
  const [pose, setPose] = useState<Pose>("front");
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [lightbox, setLightbox] = useState<string | null>(null);
  // Default: first check-in with photos vs the latest.
  useEffect(() => {
    if (!withPhotos.length) return;
    setA((v) => v || withPhotos[withPhotos.length - 1].id);
    setB((v) => v || withPhotos[0].id);
  }, [withPhotos]);
  if (withPhotos.length === 0) return <Empty>No progress photos yet. They're added with each weekly check-in.</Empty>;
  const before = withPhotos.find((l) => l.id === a);
  const after = withPhotos.find((l) => l.id === b);
  const option = (l: MetricsLog) => (
    <option key={l.id} value={l.id}>{fmtDate(l.date, { month: "short", day: "numeric", year: "numeric" })}{l.weight != null ? ` · ${l.weight}${l.unit ?? "lb"}` : ""}</option>
  );
  return (
    <div className="compare">
      <div className="row">
        <Select label="Before" value={a} onChange={(e) => setA(e.target.value)}>{withPhotos.map(option)}</Select>
        <Select label="After" value={b} onChange={(e) => setB(e.target.value)}>{withPhotos.map(option)}</Select>
        <div className="seg" role="group" aria-label="Pose">
          {POSES.map((p) => (
            <button key={p} type="button" className={`seg-btn ${pose === p ? "is-active" : ""}`} aria-pressed={pose === p} onClick={() => setPose(p)}>{p}</button>
          ))}
        </div>
      </div>
      <div className="compare-grid">
        {[before, after].map((l, i) => (
          <figure key={i}>
            {l?.photos?.[pose] ? <ProgressPhoto path={l.photos[pose]!} alt={`${pose} photo, ${fmtDate(l.date)}`} onOpen={setLightbox} /> : <div className="photo photo-missing">No {pose} photo</div>}
            <figcaption>
              <strong>{i === 0 ? "Before" : "After"}</strong> {l ? fmtDate(l.date, { month: "short", day: "numeric", year: "numeric" }) : ""}
              {l?.weight != null ? ` · ${l.weight}${l.unit ?? "lb"}` : ""}
            </figcaption>
          </figure>
        ))}
      </div>
      <PhotoLightbox url={lightbox} onClose={() => setLightbox(null)} />
    </div>
  );
}
