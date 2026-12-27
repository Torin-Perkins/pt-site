import { useEffect, useState, type FormEvent } from "react";
import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { sendPasswordResetEmail, updateProfile } from "firebase/auth";
import { auth, db } from "../firebase";
import { useSignedIn } from "../auth";
import { useLiveDoc } from "../lib/useFirestore";
import { Link } from "react-router";
import { Button, Card, Loading, PageHeader, Select, TextArea, TextInput, useAction } from "../components/ui";
import { SignedWaiverModal } from "../components/Documents";
import { useOnboarding } from "../lib/onboarding";
import { fmtDate, num } from "../lib/format";
import { isStaffRole, type Agreement, type Intake, type TrainerProfile } from "../types";

export default function Profile() {
  const { uid, profile, role, user } = useSignedIn();
  const [run, busy] = useAction();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [emergency, setEmergency] = useState("");
  const [goals, setGoals] = useState("");

  useEffect(() => {
    setName(profile?.displayName ?? "");
    setPhone(profile?.phone ?? "");
    setEmergency(profile?.emergencyContact ?? "");
    setGoals(profile?.goals ?? "");
  }, [profile?.displayName, profile?.phone, profile?.emergencyContact, profile?.goals]);

  async function save(e: FormEvent) {
    e.preventDefault();
    await run(async () => {
      await updateDoc(doc(db, "users", uid), { displayName: name.trim(), phone: phone.trim(), emergencyContact: emergency.trim(), goals: goals.trim() });
      if (name.trim() !== (user.displayName ?? "")) await updateProfile(user, { displayName: name.trim() });
    }, "Profile saved");
  }

  return (
    <>
      <PageHeader title="Profile" />
      <form onSubmit={save}>
        <Card title="About you">
          <div className="form-grid">
            <TextInput label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
            <TextInput label="Email" value={user.email ?? ""} disabled hint="Contact your coach to change your email." />
            <TextInput label="Phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} />
            <TextInput label="Emergency contact" value={emergency} onChange={(e) => setEmergency(e.target.value)} placeholder="Name & phone" />
            {role === "client" && (
              <TextArea label="Your goals" className="span-2" value={goals} onChange={(e) => setGoals(e.target.value)} maxLength={2000} placeholder="What would you like to be able to do?" />
            )}
          </div>
          <Button type="submit" busy={busy}>Save</Button>
        </Card>
      </form>
      {role === "client" && <IntakeForm uid={uid} intake={profile?.intake} />}
      {role === "client" && <MyDocuments />}
      {isStaffRole(role) && <CoachProfile uid={uid} />}
      <Card title="Password">
        <p className="muted">We'll email you a link to set a new password.</p>
        <Button variant="secondary" onClick={() => run(() => sendPasswordResetEmail(auth, user.email!), `Reset link sent to ${user.email}`)}>
          Send password reset email
        </Button>
      </Card>
    </>
  );
}

function CoachProfile({ uid }: { uid: string }) {
  const t = useLiveDoc<TrainerProfile>(`trainers/${uid}`);
  const [run, busy] = useAction();
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [specialties, setSpecialties] = useState("");
  useEffect(() => {
    if (!t.data) return;
    setDisplayName(t.data.displayName ?? "");
    setBio(t.data.bio ?? "");
    setSpecialties((t.data.specialties ?? []).join(", "));
  }, [t.data]);

  return (
    <Card title="Coach profile" actions={<span className="muted small">Shown to clients when booking</span>}>
      <div className="stack">
        <TextInput label="Name clients see" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={80} />
        <TextArea label="Bio" rows={4} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={4000} />
        <TextInput label="Specialties" value={specialties} onChange={(e) => setSpecialties(e.target.value)} placeholder="Wedding prep, weight loss, bodybuilding" />
        <div>
          <Button
            busy={busy}
            onClick={() =>
              run(
                () => updateDoc(doc(db, "trainers", uid), { displayName: displayName.trim(), bio: bio.trim(), specialties: specialties.split(",").map((s) => s.trim()).filter(Boolean) }),
                "Coach profile saved",
              )
            }
          >
            Save coach profile
          </Button>
        </div>
      </div>
    </Card>
  );
}

const GOALS = ["Wedding or event prep", "Weight loss", "Bodybuilding / build muscle", "Get stronger", "General health & energy"];
const EXPERIENCE = ["New to training", "Some experience (under 1 year)", "1–3 years", "3+ years"];

/** Onboarding questionnaire. Coaches see the answers on the client's profile. */
export function IntakeForm({ uid, intake }: { uid: string; intake?: Intake }) {
  const [run, busy] = useAction();
  const [f, setF] = useState<Record<string, string>>({});
  useEffect(() => {
    const i = intake ?? {};
    const ft = i.heightIn ? Math.floor(i.heightIn / 12) : null;
    setF({
      birthDate: i.birthDate ?? "",
      heightFt: ft != null ? String(ft) : "",
      heightIn: i.heightIn ? String(Math.round(i.heightIn - (ft ?? 0) * 12)) : "",
      unit: i.unit ?? "lb",
      startWeight: i.startWeight != null ? String(i.startWeight) : "",
      goalWeight: i.goalWeight != null ? String(i.goalWeight) : "",
      primaryGoal: i.primaryGoal ?? "",
      eventDate: i.eventDate ?? "",
      experience: i.experience ?? "",
      trainingDays: i.trainingDays != null ? String(i.trainingDays) : "",
      trainingLocation: i.trainingLocation ?? "",
      injuries: i.injuries ?? "",
      medical: i.medical ?? "",
      diet: i.diet ?? "",
      occupation: i.occupation ?? "",
      whyNow: i.whyNow ?? "",
    });
  }, [intake]);
  const set = (k: string) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const v = (k: string) => f[k] ?? "";

  async function save(e: FormEvent) {
    e.preventDefault();
    const ft = num(v("heightFt"));
    const inch = num(v("heightIn"));
    const data: Intake = {
      birthDate: v("birthDate") || null,
      heightIn: ft != null || inch != null ? (ft ?? 0) * 12 + (inch ?? 0) : null,
      unit: v("unit") === "kg" ? "kg" : "lb",
      startWeight: num(v("startWeight")),
      goalWeight: num(v("goalWeight")),
      primaryGoal: v("primaryGoal").trim(),
      eventDate: v("eventDate") || null,
      experience: v("experience"),
      trainingDays: num(v("trainingDays")),
      trainingLocation: v("trainingLocation").trim(),
      injuries: v("injuries").trim(),
      medical: v("medical").trim(),
      diet: v("diet").trim(),
      occupation: v("occupation").trim(),
      whyNow: v("whyNow").trim(),
    };
    await run(
      () => updateDoc(doc(db, "users", uid), { intake: { ...data, completedAt: intake?.completedAt ?? serverTimestamp() } }),
      intake?.completedAt ? "Questionnaire updated" : "Thanks! Your coach can see your answers now",
    );
  }

  return (
    <form onSubmit={save}>
      <Card title="Coaching questionnaire" actions={intake?.completedAt ? <span className="muted small">Your coach can see this</span> : <span className="badge badge-warn">Please fill this in</span>}>
        <p className="muted small">Helps your coach build the right plan. You can update it any time.</p>
        <div className="form-grid">
          <Select label="Main goal" value={v("primaryGoal")} onChange={set("primaryGoal")} required>
            <option value="">Choose one…</option>
            {GOALS.map((g) => <option key={g} value={g}>{g}</option>)}
            {v("primaryGoal") && !GOALS.includes(v("primaryGoal")) && <option value={v("primaryGoal")}>{v("primaryGoal")}</option>}
          </Select>
          <TextInput label="Wedding / event date (if any)" type="date" value={v("eventDate")} onChange={set("eventDate")} />
          <TextInput label="Date of birth" type="date" value={v("birthDate")} onChange={set("birthDate")} />
          <div className="row">
            <TextInput label="Height (ft)" type="number" min={3} max={8} value={v("heightFt")} onChange={set("heightFt")} />
            <TextInput label="(in)" type="number" min={0} max={11} value={v("heightIn")} onChange={set("heightIn")} />
          </div>
          <div className="row">
            <TextInput label="Current weight" type="number" step="0.1" min={0} value={v("startWeight")} onChange={set("startWeight")} />
            <TextInput label="Goal weight" type="number" step="0.1" min={0} value={v("goalWeight")} onChange={set("goalWeight")} />
            <Select label="Unit" value={v("unit")} onChange={set("unit")}>
              <option value="lb">lb</option>
              <option value="kg">kg</option>
            </Select>
          </div>
          <Select label="Training experience" value={v("experience")} onChange={set("experience")}>
            <option value="">Choose one…</option>
            {EXPERIENCE.map((x) => <option key={x} value={x}>{x}</option>)}
          </Select>
          <TextInput label="Days per week you can train" type="number" min={1} max={7} value={v("trainingDays")} onChange={set("trainingDays")} />
          <TextInput label="Where you'll train" value={v("trainingLocation")} onChange={set("trainingLocation")} placeholder="Gym, home with dumbbells, in person in Vancouver…" maxLength={200} />
          <TextInput label="Occupation" value={v("occupation")} onChange={set("occupation")} placeholder="Desk job, on your feet, shift work…" maxLength={200} />
          <TextArea label="Why now? What would make the next 3 months a success?" className="span-2" value={v("whyNow")} onChange={set("whyNow")} maxLength={2000} />
          <TextArea label="Injuries, pain or limitations" className="span-2" value={v("injuries")} onChange={set("injuries")} maxLength={2000} placeholder="Old knee injury, lower back tightness… or 'none'" />
          <TextArea label="Medical conditions or medications your coach should know about" className="span-2" value={v("medical")} onChange={set("medical")} maxLength={2000} />
          <TextArea label="Diet & food preferences" className="span-2" value={v("diet")} onChange={set("diet")} maxLength={2000} placeholder="Allergies, foods you love or avoid, typical day of eating…" />
        </div>
        <Button type="submit" busy={busy}>{intake?.completedAt ? "Update answers" : "Send to my coach"}</Button>
      </Card>
    </form>
  );
}

/** The client's signed onboarding documents. */
function MyDocuments() {
  const { uid, profile } = useSignedIn();
  const ob = useOnboarding(uid, profile);
  const [view, setView] = useState<Agreement | null>(null);
  const waivers = ob.agreements.filter((a) => a.type === "waiver");
  return (
    <Card title="Your documents" actions={<Link className="link" to="/onboarding">Getting started</Link>}>
      {ob.loading ? (
        <Loading />
      ) : (
        <ul className="simple-list">
          <li>
            <span>Welcome packet</span>
            <span className="muted small">{ob.packet ? `Read ${fmtDate(ob.packet.agreedAt)}` : "Not read yet"}</span>
          </li>
          <li>
            <span>Health screening</span>
            <span className="muted small">{ob.health ? `Updated ${fmtDate(ob.health.agreedAt)}` : "Not done yet"}</span>
          </li>
          {waivers.length === 0 && (
            <li><span>Liability waiver</span><span className="muted small">Not signed yet</span></li>
          )}
          {waivers.map((w) => (
            <li key={w.id}>
              <span>Liability waiver <span className="muted small">v{w.version}{w.id !== ob.waiver?.id ? " (replaced)" : ""}</span></span>
              <span className="muted small">Signed {fmtDate(w.agreedAt)}</span>
              <Button size="sm" variant="ghost" onClick={() => setView(w)}>View</Button>
            </li>
          ))}
        </ul>
      )}
      <SignedWaiverModal agreement={view} onClose={() => setView(null)} />
    </Card>
  );
}
