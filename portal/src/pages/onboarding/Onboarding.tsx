import { useEffect, useState } from "react";
import type { Timestamp } from "firebase/firestore";
import { Link } from "react-router";
import { doc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { db } from "../../firebase";
import { useSignedIn } from "../../auth";
import { useOnboarding, type StepId } from "../../lib/onboarding";
import { displayNameOf, fmtDate } from "../../lib/format";
import {
  BUSINESS,
  HEALTH_QUESTIONS,
  PACKET,
  PACKET_VERSION,
  WAIVER,
  WAIVER_TITLE,
  WAIVER_VERSION,
  docToText,
  type Clearance,
} from "../../content/onboarding";
import { DocBody, HealthAnswers, SignedWaiverModal } from "../../components/Documents";
import { Button, ErrorNote, Loading, PageHeader, TextArea, TextInput, useAction } from "../../components/ui";
import { IntakeForm } from "../Profile";
import type { Agreement } from "../../types";

export default function Onboarding() {
  const { uid, profile } = useSignedIn();
  const ob = useOnboarding(uid, profile);
  // null = follow the first unfinished step; "none" = everything collapsed.
  const [open, setOpen] = useState<StepId | "none" | null>(null);
  const firstOpen = ob.steps.find((s) => !s.done)?.id ?? null;
  const current = open ?? firstOpen;

  if (ob.loading) return <Loading />;
  const required = ob.steps.filter((s) => s.required);
  const pct = Math.round((ob.steps.filter((s) => s.done).length / ob.steps.length) * 100);

  return (
    <>
      <PageHeader title="Getting started" subtitle={`A few steps before we start training together. It takes about 10 minutes.`} />
      {ob.error && <ErrorNote>{ob.error}</ErrorNote>}
      <div className="ob-progress" aria-label={`${ob.doneCount} of ${ob.steps.length} steps done`}>
        <div className="ob-progress-bar"><span style={{ width: `${pct}%` }} /></div>
        <span className="muted small">{ob.doneCount} of {ob.steps.length} done</span>
      </div>
      {ob.complete && (
        <div className="banner banner-ok">
          {ob.allDone ? "You're all set. Welcome aboard!" : "The required steps are done and you can book sessions."}{" "}
          {!ob.allDone && <>Send your <Link to="/checkin">baseline check-in</Link> when you're ready.</>}
        </div>
      )}
      {!ob.complete && required.some((s) => s.id === "waiver" && !s.done) && ob.oldWaiver && (
        <div className="banner">The waiver has been updated since you last signed it. Please review and sign the new version.</div>
      )}
      <ol className="ob-steps">
        {ob.steps.map((s, i) => {
          const isOpen = current === s.id;
          return (
            <li key={s.id} className={`ob-step ${s.done ? "is-done" : ""} ${isOpen ? "is-open" : ""}`}>
              <button type="button" className="ob-step-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? "none" : s.id)}>
                <span className="ob-num" aria-hidden="true">{s.done ? "✓" : i + 1}</span>
                <span className="ob-title">
                  {s.label}
                  {!s.required && <span className="muted small"> · recommended</span>}
                </span>
                <span className="ob-state">{s.done ? "Done" : isOpen ? "" : "To do"}</span>
              </button>
              {isOpen && (
                <div className="ob-step-body">
                  {s.id === "packet" && <PacketStep done={s.done} agreedAt={ob.packet?.agreedAt} />}
                  {s.id === "health" && <HealthStep latest={ob.health} />}
                  {s.id === "waiver" && <WaiverStep signed={ob.waiver} />}
                  {s.id === "intake" && <IntakeForm uid={uid} intake={profile?.intake} />}
                  {s.id === "baseline" &&
                    (s.done ? (
                      <p>Baseline sent. See it on your <Link to="/progress">Progress</Link> page.</p>
                    ) : (
                      <div className="stack-sm">
                        <p>Your first check-in is the starting point we compare everything against: weight, measurements and front, side and back photos.</p>
                        <div><Link className="btn btn-primary" to="/checkin">Send baseline check-in</Link></div>
                      </div>
                    ))}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}

// ------------------------------------------------------------------ steps

function PacketStep({ done, agreedAt }: { done: boolean; agreedAt?: Timestamp }) {
  const { uid } = useSignedIn();
  const [run, busy] = useAction();
  return (
    <div className="stack">
      <div className="doc-scroll" tabIndex={0} aria-label="Welcome packet">
        <DocBody sections={PACKET} />
      </div>
      <div className="row">
        <Button variant="secondary" onClick={() => window.print()}>Print packet</Button>
        {done ? (
          <span className="muted small">Read {agreedAt ? fmtDate(agreedAt) : ""}</span>
        ) : (
          <Button
            busy={busy}
            onClick={() =>
              run(() => setDoc(doc(db, "users", uid, "agreements", `packet-${PACKET_VERSION}`), { type: "packet", version: PACKET_VERSION, agreedAt: serverTimestamp() }), "Thanks! On to the next step")
            }
          >
            I've read the welcome packet
          </Button>
        )}
      </div>
    </div>
  );
}

function HealthStep({ latest }: { latest: Agreement | null }) {
  const { uid, profile } = useSignedIn();
  const [run, busy] = useAction();
  const [editing, setEditing] = useState(!latest);
  const [answers, setAnswers] = useState<Record<string, boolean | undefined>>({});
  const [details, setDetails] = useState("");
  const [clearance, setClearance] = useState<Clearance | "">("");
  const [emergency, setEmergency] = useState("");

  useEffect(() => {
    setAnswers(latest?.answers ?? {});
    setDetails(latest?.details ?? "");
    setClearance(latest?.clearance && latest.clearance !== "not_needed" ? latest.clearance : "");
    setEmergency(latest?.emergencyContact ?? profile?.emergencyContact ?? "");
  }, [latest, profile?.emergencyContact]);

  const anyYes = HEALTH_QUESTIONS.some((q) => answers[q.id]);
  const allAnswered = HEALTH_QUESTIONS.every((q) => answers[q.id] !== undefined);
  const valid = allAnswered && emergency.trim().length >= 5 && (!anyYes || (details.trim().length > 0 && clearance));

  async function submit() {
    const ok = await run(async () => {
      await setDoc(doc(db, "users", uid, "agreements", `health-${Date.now()}`), {
        type: "health",
        version: "1",
        answers: Object.fromEntries(HEALTH_QUESTIONS.map((q) => [q.id, !!answers[q.id]])),
        details: details.trim(),
        clearance: anyYes ? clearance : "not_needed",
        emergencyContact: emergency.trim(),
        agreedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, "users", uid), { emergencyContact: emergency.trim() });
      return true;
    }, "Health screening saved");
    if (ok) setEditing(false);
  }

  if (latest && !editing) {
    return (
      <div className="stack-sm">
        <HealthAnswers health={latest} />
        <div><Button size="sm" variant="secondary" onClick={() => setEditing(true)}>Something changed? Update my answers</Button></div>
      </div>
    );
  }

  return (
    <div className="stack">
      <p className="muted">Answer honestly. A "yes" doesn't stop you training; it tells me to adjust your plan and that you should check with your doctor first.</p>
      <ol className="health-qs">
        {HEALTH_QUESTIONS.map((q) => (
          <li key={q.id}>
            <fieldset className="yn">
              <legend>{q.text}</legend>
              {([["Yes", true], ["No", false]] as const).map(([label, v]) => (
                <label key={label} className={`yn-opt ${answers[q.id] === v ? "is-active" : ""}`}>
                  <input type="radio" name={`hq-${q.id}`} checked={answers[q.id] === v} onChange={() => setAnswers((a) => ({ ...a, [q.id]: v }))} />
                  {label}
                </label>
              ))}
            </fieldset>
          </li>
        ))}
      </ol>
      {anyYes && (
        <div className="stack ob-yes">
          <TextArea label="Tell me more about each yes" rows={3} value={details} onChange={(e) => setDetails(e.target.value)} maxLength={2000} placeholder="e.g. Blood pressure medication since 2022, well controlled. Left knee meniscus surgery in March." />
          <fieldset className="fieldset">
            <legend>Medical clearance</legend>
            {(
              [
                ["have", "My doctor has cleared me for exercise"],
                ["will_get", "I'll check with my doctor before starting hard training"],
                ["declined", "I choose to train without checking with my doctor, at my own risk"],
              ] as [Clearance, string][]
            ).map(([v, label]) => (
              <label key={v} className="radio">
                <input type="radio" name="clearance" checked={clearance === v} onChange={() => setClearance(v)} />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>
        </div>
      )}
      <TextInput label="Emergency contact (name, relationship, phone)" value={emergency} onChange={(e) => setEmergency(e.target.value)} maxLength={200} placeholder="Sam Whitfield, spouse, (360) 555-0100" />
      <div className="row">
        <Button busy={busy} disabled={!valid} onClick={submit}>Save health screening</Button>
        {latest && <Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>}
        {!allAnswered && <span className="muted small">Answer every question to continue.</span>}
      </div>
    </div>
  );
}

function WaiverStep({ signed }: { signed: Agreement | null }) {
  const { uid, user, profile } = useSignedIn();
  const [run, busy] = useAction();
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [view, setView] = useState(false);

  if (signed) {
    return (
      <div className="stack-sm">
        <p>Signed by <strong>{signed.signedName}</strong> on {fmtDate(signed.agreedAt, { month: "long", day: "numeric", year: "numeric" })}.</p>
        <div><Button size="sm" variant="secondary" onClick={() => setView(true)}>View or print signed copy</Button></div>
        <SignedWaiverModal agreement={view ? signed : null} onClose={() => setView(false)} />
      </div>
    );
  }

  const valid = agree && name.trim().length >= 3;
  async function sign() {
    await run(
      () =>
        setDoc(doc(db, "users", uid, "agreements", `waiver-${WAIVER_VERSION}`), {
          type: "waiver",
          version: WAIVER_VERSION,
          title: WAIVER_TITLE,
          text: docToText(WAIVER_TITLE, WAIVER),
          signedName: name.trim(),
          email: user.email ?? null,
          userAgent: navigator.userAgent.slice(0, 300),
          agreedAt: serverTimestamp(),
        }),
      "Waiver signed. Thank you!",
    );
  }

  return (
    <div className="stack">
      <p className="muted">Please read the whole agreement. The parts in capitals are the most important: you're accepting the risks of training and giving up the right to sue {BUSINESS} for ordinary accidents.</p>
      <div className="doc-scroll" tabIndex={0} aria-label={WAIVER_TITLE}>
        <h2 className="doc-title">{WAIVER_TITLE}</h2>
        <DocBody sections={WAIVER} />
      </div>
      <label className="checkbox ob-agree">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        <span>I have read and understand this agreement, I am at least 18 years old, and I agree to its terms, including the assumption of risk and release of liability.</span>
      </label>
      <div className="form-grid">
        <TextInput label="Type your full legal name to sign" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="name" placeholder={displayNameOf(profile ?? { email: user.email })} />
        <TextInput label="Date" value={fmtDate(new Date(), { month: "long", day: "numeric", year: "numeric" })} readOnly />
      </div>
      {name.trim() && <p className="signature-preview" aria-hidden="true">{name.trim()}</p>}
      <div className="row">
        <Button busy={busy} disabled={!valid} onClick={sign}>I agree, sign waiver</Button>
      </div>
    </div>
  );
}
