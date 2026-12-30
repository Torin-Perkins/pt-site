import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { collection, doc, limit, orderBy, query, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../../firebase";
import { useSignedIn } from "../../auth";
import { useLiveDoc, useLiveQuery } from "../../lib/useFirestore";
import { displayNameOf, isoDay, num } from "../../lib/format";
import { WEEKDAY_LABEL, checkinSchedule, measurement } from "../../lib/checkins";
import { uploadProgressPhoto } from "../../lib/photos";
import { Button, Card, PageHeader, Select, TextArea, TextInput, useAction } from "../../components/ui";
import { MEASUREMENTS, POSES, RATINGS, type ClientMeta, type Measurements, type MetricsLog, type Pose, type RatingKey, type UserProfile } from "../../types";

const POSE_TIPS: Record<Pose, string> = {
  front: "Facing the camera, arms relaxed",
  side: "Side on, arms relaxed",
  back: "Back to the camera",
};

/**
 * The weekly check-in. Clients fill it in at /checkin; a coach can enter one
 * for a client at /clients/:clientId/checkin (in person, over the phone, or
 * for a basic client with no login).
 */
export default function CheckinForm() {
  const me = useSignedIn();
  const { clientId } = useParams();
  const coach = Boolean(clientId);
  const uid = clientId ?? me.uid;
  const clientDoc = useLiveDoc<UserProfile>(coach ? `users/${uid}` : null);
  const profile = coach ? clientDoc.data : me.profile;
  const clientName = coach ? displayNameOf(clientDoc.data) : "";
  const backTo = coach ? `/clients/${uid}?tab=checkins` : "/progress";
  const navigate = useNavigate();
  const [run, busy] = useAction();
  const meta = useLiveDoc<ClientMeta>(`clientMeta/${uid}`);
  const recent = useLiveQuery<MetricsLog>(() => query(collection(db, "users", uid, "metrics"), orderBy("date", "desc"), limit(1)), [uid]);
  const last = recent.data[0];

  const [date, setDate] = useState(isoDay());
  const [weight, setWeight] = useState("");
  const [unit, setUnit] = useState<"lb" | "kg">("lb");
  const [bodyFat, setBodyFat] = useState("");
  const [measures, setMeasures] = useState<Record<keyof Measurements, string>>({ chestIn: "", waistIn: "", hipsIn: "", armIn: "", thighIn: "" });
  const [ratings, setRatings] = useState<Partial<Record<RatingKey, number>>>({});
  const [sleep, setSleep] = useState("");
  const [steps, setSteps] = useState("");
  const [wins, setWins] = useState("");
  const [struggles, setStruggles] = useState("");
  const [questions, setQuestions] = useState("");
  const [feedback, setFeedback] = useState("");
  const [files, setFiles] = useState<Partial<Record<Pose, File>>>({});
  const [progress, setProgress] = useState("");

  useEffect(() => {
    const u = last?.unit ?? profile?.intake?.unit;
    if (u) setUnit(u);
  }, [last?.unit, profile?.intake?.unit]);

  const previews = useMemo(() => Object.fromEntries(POSES.map((p) => [p, files[p] ? URL.createObjectURL(files[p]!) : null])) as Record<Pose, string | null>, [files]);
  useEffect(() => () => Object.values(previews).forEach((u) => u && URL.revokeObjectURL(u)), [previews]);

  const schedule = checkinSchedule(meta.data, last);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const ref = doc(collection(db, "users", uid, "metrics"));
    const ok = await run(async () => {
      const photos: Partial<Record<Pose, string>> = {};
      const poses = POSES.filter((p) => files[p]);
      for (const [i, p] of poses.entries()) {
        setProgress(`Uploading photo ${i + 1} of ${poses.length}…`);
        photos[p] = await uploadProgressPhoto(uid, ref.id, p, files[p]!);
      }
      setProgress("Saving…");
      const m: Measurements = {};
      for (const { key } of MEASUREMENTS) {
        const v = num(measures[key]);
        if (v != null) m[key] = v;
      }
      await setDoc(ref, {
        weekly: true,
        date,
        weight: num(weight),
        unit,
        bodyFatPct: num(bodyFat),
        measurements: m,
        ratings,
        sleepHours: num(sleep),
        stepsAvg: num(steps),
        wins: wins.trim(),
        struggles: struggles.trim(),
        questions: questions.trim(),
        photos,
        notes: "",
        ...(coach
          ? {
              enteredBy: me.uid,
              enteredByName: displayNameOf(me.profile).slice(0, 80),
              // The coach entered it, so it doesn't need reviewing.
              reviewedBy: me.uid,
              reviewedAt: serverTimestamp(),
              ...(feedback.trim() ? { trainerComment: feedback.trim() } : {}),
            }
          : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return true;
    }, coach ? "Check-in saved" : "Check-in sent to your coach");
    setProgress("");
    if (ok) navigate(backTo);
  }

  const hasSomething = weight || Object.values(measures).some(Boolean) || Object.keys(ratings).length || Object.keys(files).length || wins || struggles || questions;

  return (
    <>
      {coach && <p className="crumbs"><Link to={backTo}>← {clientName || "Client"}</Link></p>}
      <PageHeader
        title={coach ? `Check-in for ${clientName || "client"}` : "Weekly check-in"}
        subtitle={
          coach
            ? "Enter what they told you or what you measured. Leave out anything you don't have. They'll see it in their progress, marked as entered by you."
            : meta.data?.checkInDay
              ? `Your check-in day is ${WEEKDAY_LABEL[meta.data.checkInDay]}. ${schedule.state === "done" ? "You've already checked in this week; sending another is fine." : ""}`
              : "Takes about 3 minutes. Your coach reviews it and replies here."
        }
        actions={coach ? null : <Link className="btn btn-ghost" to="/progress">My progress</Link>}
      />
      <form onSubmit={submit} className="checkin-form">
        <Card title="1. Body">
          <div className="form-grid form-grid-4">
            <TextInput label="Date" type="date" value={date} max={isoDay()} onChange={(e) => setDate(e.target.value)} required />
            <TextInput label="Weight" type="number" step="0.1" min={0} inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} hint={last?.weight != null ? `Last time: ${last.weight}${last.unit ?? "lb"}` : "First thing in the morning, after the bathroom"} />
            <Select label="Unit" value={unit} onChange={(e) => setUnit(e.target.value as "lb" | "kg")}>
              <option value="lb">lb</option>
              <option value="kg">kg</option>
            </Select>
            <TextInput label="Body fat % (optional)" type="number" step="0.1" min={0} max={70} inputMode="decimal" value={bodyFat} onChange={(e) => setBodyFat(e.target.value)} />
          </div>
          <p className="muted small">Measurements in inches, at the widest point (waist at the belly button). Skip any you don't track.</p>
          <div className="form-grid form-grid-5">
            {MEASUREMENTS.map((m) => {
              const prev = last ? measurement(last, m.key) : null;
              return (
                <TextInput
                  key={m.key}
                  label={m.label}
                  type="number"
                  step="0.1"
                  min={0}
                  inputMode="decimal"
                  value={measures[m.key]}
                  onChange={(e) => setMeasures((x) => ({ ...x, [m.key]: e.target.value }))}
                  hint={prev != null ? `Last: ${prev}` : undefined}
                />
              );
            })}
          </div>
        </Card>

        <Card title="2. Progress photos">
          <p className="muted small">{coach ? "Photos you took of them, or ones they sent you. Only the client and coaches can see these." : "Same spot, same lighting, fitted clothes. Only you and your coach can see these."}</p>
          <div className="photo-inputs">
            {POSES.map((p) => (
              <label key={p} className={`photo-input ${previews[p] ? "has-photo" : ""}`}>
                {previews[p] ? <img src={previews[p]!} alt={`${p} photo preview`} /> : <span className="photo-input-empty"><strong>Add {p}</strong><small>{POSE_TIPS[p]}</small></span>}
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    setFiles((x) => {
                      const next = { ...x };
                      if (f) next[p] = f;
                      else delete next[p];
                      return next;
                    });
                  }}
                />
                {previews[p] && <span className="photo-input-change">Change {p}</span>}
              </label>
            ))}
          </div>
        </Card>

        <Card title={coach ? "3. Their week" : "3. How was your week?"}>
          <p className="muted small">{coach ? "Rate each from 1 to 10, as they told you. Skip any you didn't ask about." : "Rate each from 1 to 10."}</p>
          <div className="rating-inputs">
            {RATINGS.map((r) => (
              <fieldset key={r.key} className="rating-input">
                <legend>{r.label}</legend>
                <div className="scale" role="radiogroup" aria-label={r.label}>
                  {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                    <label key={n} className={`scale-btn ${ratings[r.key] === n ? "is-active" : ""}`}>
                      <input type="radio" name={r.key} value={n} checked={ratings[r.key] === n} onChange={() => setRatings((x) => ({ ...x, [r.key]: n }))} className="sr-only" />
                      {n}
                    </label>
                  ))}
                </div>
                <div className="scale-ends"><span>{r.low}</span><span>{r.high}</span></div>
              </fieldset>
            ))}
          </div>
          <div className="form-grid">
            <TextInput label="Average sleep (hours/night)" type="number" step="0.5" min={0} max={24} inputMode="decimal" value={sleep} onChange={(e) => setSleep(e.target.value)} />
            <TextInput label="Average daily steps" type="number" step="100" min={0} inputMode="numeric" value={steps} onChange={(e) => setSteps(e.target.value)} />
          </div>
        </Card>

        <Card title={coach ? "4. Notes" : "4. Talk to your coach"}>
          <div className="stack">
            <TextArea label="Wins this week" value={wins} onChange={(e) => setWins(e.target.value)} maxLength={2000} placeholder="New PR, hit your protein every day, jeans fit better…" />
            <TextArea label="What was hard?" value={struggles} onChange={(e) => setStruggles(e.target.value)} maxLength={2000} placeholder="Missed sessions, travel, cravings, aches…" />
            <TextArea label={coach ? "Their questions" : "Questions for your coach"} value={questions} onChange={(e) => setQuestions(e.target.value)} maxLength={2000} />
            {coach && <TextArea label="Your feedback (they'll see this)" value={feedback} onChange={(e) => setFeedback(e.target.value)} maxLength={2000} placeholder="Great week. Let's keep protein at 160 g and add a 4th session." />}
          </div>
        </Card>

        <div className="form-submit">
          {progress && <span className="muted small" role="status">{progress}</span>}
          {coach && <Link className="btn btn-ghost" to={backTo}>Cancel</Link>}
          <Button type="submit" busy={busy} disabled={!hasSomething}>{coach ? "Save check-in" : "Send check-in"}</Button>
        </div>
      </form>
    </>
  );
}
