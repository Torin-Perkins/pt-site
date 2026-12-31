import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { collection, deleteDoc, doc, limit, orderBy, query, serverTimestamp, setDoc, where } from "firebase/firestore";
import { call, db } from "../../firebase";
import { useSignedIn } from "../../auth";
import { useLiveDoc, useLiveQuery } from "../../lib/useFirestore";
import { addDays, displayNameOf, fmtDate, isoDay, num } from "../../lib/format";
import {
  WEEKDAY_LABEL,
  ageFrom,
  checkinCompliance,
  checkinSchedule,
  clientStatus,
  feetInches,
  measurement,
  needsReview,
  signed,
  startDateOf,
  weekNumber,
} from "../../lib/checkins";
import { Avatar, Badge, Button, Card, Empty, ErrorNote, ExportButtons, Loading, Modal, Select, Tabs, TextArea, TextInput, useAction } from "../../components/ui";
import { NutritionLogList, WorkoutLogList } from "../../components/Logs";
import { CheckinCard, CheckinList, PhotoCompare } from "../../components/Checkins";
import { ProgressCharts } from "../../components/Progress";
import { LineChart } from "../../components/Charts";
import { SessionList } from "../../components/Sessions";
import { InvoiceTable } from "../../components/Invoices";
import InvoiceModal from "../../components/InvoiceModal";
import NutritionPlanView from "../../components/NutritionPlanView";
import AssignWorkoutModal from "../workouts/AssignWorkoutModal";
import NutritionPlanModal, { STYLE_LABEL } from "./NutritionPlanModal";
import { useOnboarding } from "../../lib/onboarding";
import { HealthAnswers, SignedWaiverModal, printBlankWaiver, signedStamp } from "../../components/Documents";
import { PortalAccessCard } from "../../components/ClientAccess";
import { BillingSwitch } from "../../components/BillingSwitch";
import { useAppSettings } from "../../lib/settings";
import { downloadNutritionCsv, exportProgram, printNutritionPlan } from "../../lib/planExports";
import { WAIVER, WAIVER_TITLE, WAIVER_VERSION, docToText } from "../../content/onboarding";
import { BookModal } from "../schedule/TrainerSchedule";
import { useCredits } from "../../lib/data";
import { CLIENT_STATUSES, CURRENT_SUB_STATUSES, WEEKDAYS, type ClientMeta, type ClientStatus, type MembershipAssignment, type Weekday } from "../../types";
import type { Agreement, Assignment, BillingPlan, CreditEntry, Invoice, Subscription, MetricsLog, NutritionLog, NutritionPlan, Session, UserProfile, WorkoutLog } from "../../types";

type Tab = "overview" | "checkins" | "progress" | "workouts" | "nutrition" | "sessions" | "billing" | "profile";

const STATUS_TONE: Record<ClientStatus, string> = { onboarding: "requested", active: "active", paused: "past_due", archived: "canceled" };

export default function ClientDetail() {
  const { id = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as Tab) || "overview";
  const client = useLiveDoc<UserProfile>(`users/${id}`);
  const meta = useLiveDoc<ClientMeta>(`clientMeta/${id}`);
  const checkins = useLiveQuery<MetricsLog>(() => query(collection(db, "users", id, "metrics"), orderBy("date", "desc"), limit(200)), [id]);
  const since = useMemo(() => isoDay(addDays(new Date(), -30)), []);
  const recentWorkouts = useLiveQuery<WorkoutLog>(() => query(collection(db, "users", id, "workoutLogs"), where("date", ">=", since), orderBy("date", "desc")), [id, since]);
  const ob = useOnboarding(id, client.data);
  const { billing } = useAppSettings();

  if (client.loading) return <Loading />;
  if (client.error) return <ErrorNote>{client.error}</ErrorNote>;
  if (!client.data) return <Empty>Client not found.</Empty>;
  const c = client.data;
  const logs = checkins.data;
  const toReview = logs.filter(needsReview).length;

  return (
    <>
      <p className="crumbs"><Link to="/clients">← Clients</Link></p>
      <ClientHeader client={c} meta={meta.data} logs={logs} ob={ob} onOpenProfile={() => setParams({ tab: "profile" })} />
      <ClientStats client={c} meta={meta.data} logs={logs} workouts30={recentWorkouts.data.filter((w) => w.status !== "in_progress").length} />
      <Tabs
        value={tab}
        onChange={(t) => setParams({ tab: t })}
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "checkins", label: "Check-ins", count: toReview },
          { id: "progress", label: "Progress" },
          { id: "workouts", label: "Workouts" },
          { id: "nutrition", label: "Nutrition" },
          { id: "sessions", label: "Sessions" },
          ...(billing ? [{ id: "billing" as Tab, label: "Billing" }] : []),
          { id: "profile", label: "Profile" },
        ]}
      />
      {checkins.error && <ErrorNote>{checkins.error}</ErrorNote>}
      {tab === "overview" && <Overview client={c} meta={meta.data} logs={logs} loading={checkins.loading} onTab={(t) => setParams({ tab: t })} />}
      {tab === "checkins" && (
        <Card title="Weekly check-ins" actions={<Link className="btn btn-primary btn-sm" to={`/clients/${id}/checkin`}>Enter a check-in</Link>}>
          {checkins.loading ? <Loading /> : <CheckinList clientId={id} logs={logs} staff empty={c.managed ? "No check-ins yet. Use \"Enter a check-in\" to record their weigh-ins, measurements and photos." : "No check-ins yet. Clients send one each week from their portal, or you can enter one for them."} />}
        </Card>
      )}
      {tab === "progress" && <ProgressTab meta={meta.data} client={c} logs={logs} loading={checkins.loading} />}
      {tab === "workouts" && <WorkoutsTab clientId={id} clientName={displayNameOf(c)} />}
      {tab === "nutrition" && <NutritionTab clientId={id} clientName={displayNameOf(c)} />}
      {tab === "sessions" && <SessionsTab clientId={id} />}
      {tab === "billing" && (billing ? <BillingTab clientId={id} /> : <BillingSwitch on={false} />)}
      {tab === "profile" && <ProfileTab client={c} meta={meta.data} ob={ob} />}
    </>
  );
}

// ------------------------------------------------------------------ header

function ClientHeader({ client, meta, logs, ob, onOpenProfile }: { client: UserProfile; meta: ClientMeta | null; logs: MetricsLog[]; ob: Onboarding; onOpenProfile: () => void }) {
  const status = clientStatus(client, meta);
  const start = startDateOf(client, meta);
  const week = weekNumber(start);
  const schedule = checkinSchedule(meta, logs[0]);
  const age = ageFrom(client.intake?.birthDate);
  const scheduleText =
    schedule.state === "done"
      ? `Checked in · next ${fmtDate(schedule.nextDate, { weekday: "short", month: "short", day: "numeric" })}`
      : schedule.state === "due"
        ? "Check-in due today"
        : schedule.state === "overdue"
          ? `Check-in overdue (was due ${fmtDate(schedule.dueDate, { weekday: "short", month: "short", day: "numeric" })})`
          : `First check-in ${fmtDate(schedule.nextDate, { weekday: "short", month: "short", day: "numeric" })}`;
  return (
    <section className="client-hero">
      <Avatar name={displayNameOf(client)} />
      <div className="client-hero-main">
        <div className="client-hero-top">
          <h1>{displayNameOf(client)}</h1>
          <Badge status={STATUS_TONE[status]}>{CLIENT_STATUSES.find((s) => s.id === status)?.label}</Badge>
          {client.role && client.role !== "client" && <Badge status={client.role}>{client.role}</Badge>}
        </div>
        <p className="client-hero-sub">
          {[meta?.program || "No program set", week ? `Week ${week}` : null, age != null ? `${age} yrs` : null, feetInches(client.intake?.heightIn)].filter(Boolean).join(" · ")}
        </p>
        <p className="client-hero-contact muted small">
          {client.email && <a href={`mailto:${client.email}`}>{client.email}</a>}
          {client.phone && <> · <a href={`tel:${client.phone}`}>{client.phone}</a></>}
        </p>
        {meta?.tags?.length ? <ul className="chips chips-tight">{meta.tags.map((t) => <li key={t} className="chip">{t}</li>)}</ul> : null}
        {!ob.loading && (!ob.waiver || ob.healthFlag || !ob.complete || client.managed) && (
          <ul className="hero-flags">
            {!ob.waiver && <li className="flag-bad">{ob.oldWaiver ? "New waiver not signed" : "Waiver not signed"}</li>}
            {ob.healthFlag && <li className="flag-warn">Health screening: review answers</li>}
            {client.managed ? <li>{client.invite?.sentAt ? "Invited, no login yet" : "Basic client · no portal login"}</li> : !ob.complete && <li>Onboarding {ob.doneCount}/{ob.steps.length}</li>}
          </ul>
        )}
      </div>
      <div className="client-hero-side">
        <span className={`checkin-pill checkin-${schedule.state}`}>{scheduleText}</span>
        <span className="muted small">Check-in day: {WEEKDAY_LABEL[schedule.day]}</span>
        <Button size="sm" variant="secondary" onClick={onOpenProfile}>Edit coaching details</Button>
      </div>
    </section>
  );
}

function ClientStats({ client, meta, logs, workouts30 }: { client: UserProfile; meta: ClientMeta | null; logs: MetricsLog[]; workouts30: number }) {
  const weighed = logs.filter((l) => l.weight != null);
  const latest = weighed[0];
  const unit = latest?.unit ?? client.intake?.unit ?? "lb";
  const startWeight = client.intake?.startWeight ?? weighed[weighed.length - 1]?.weight ?? null;
  const goal = meta?.goalWeight ?? client.intake?.goalWeight ?? null;
  const waists = logs.map((l) => measurement(l, "waistIn")).filter((v): v is number => v != null);
  const compliance = checkinCompliance(logs, startDateOf(client, meta));
  const last = logs[0];
  return (
    <dl className="stats stats-cards client-stats">
      <div className="stat">
        <dt>Current weight</dt>
        <dd>{latest?.weight ?? "—"}{latest && <small>{unit}</small>}</dd>
        {latest && startWeight != null && <p className="stat-note">{signed(latest.weight! - startWeight)}{unit} since start</p>}
      </div>
      <div className="stat">
        <dt>Goal</dt>
        <dd>{goal ?? "—"}{goal != null && <small>{unit}</small>}</dd>
        {goal != null && latest?.weight != null && <p className="stat-note">{Math.abs(latest.weight - goal) < 0.05 ? "Reached" : `${Math.abs(latest.weight - goal).toFixed(1)}${unit} to go`}</p>}
      </div>
      <div className="stat">
        <dt>Waist</dt>
        <dd>{waists[0] ?? "—"}{waists.length > 0 && <small>in</small>}</dd>
        {waists.length > 1 && <p className="stat-note">{signed(waists[0] - waists[waists.length - 1])}in since start</p>}
      </div>
      <div className="stat">
        <dt>Check-ins</dt>
        <dd>{compliance ? `${compliance.done}/${compliance.total}` : logs.length}</dd>
        <p className="stat-note">{compliance ? `weeks, last ${compliance.total}` : "total"}</p>
      </div>
      <div className="stat">
        <dt>Last check-in</dt>
        <dd className="dd-text">{last ? fmtDate(last.date, { month: "short", day: "numeric" }) : "—"}</dd>
        {last && <p className="stat-note">{needsReview(last) ? "Needs your review" : "Reviewed"}</p>}
      </div>
      <div className="stat">
        <dt>Workouts</dt>
        <dd>{workouts30}</dd>
        <p className="stat-note">last 30 days</p>
      </div>
    </dl>
  );
}

// ------------------------------------------------------------------ tabs

function Overview({ client, meta, logs, loading, onTab }: { client: UserProfile; meta: ClientMeta | null; logs: MetricsLog[]; loading: boolean; onTab: (t: Tab) => void }) {
  const notes = useLiveDoc<{ id: string; text: string }>(`clientNotes/${client.id}`);
  const [text, setText] = useState("");
  const [run, busy] = useAction();
  useEffect(() => setText(notes.data?.text ?? ""), [notes.data?.text]);
  const weights = logs.filter((l) => l.weight != null).map((l) => ({ date: l.date, value: l.weight! })).reverse();
  const unit = logs.find((l) => l.unit)?.unit ?? "lb";
  const i = client.intake;

  return (
    <div className="grid-2">
      <div>
        <Card title="Latest check-in" actions={logs.length > 1 ? <button type="button" className="link" onClick={() => onTab("checkins")}>All check-ins</button> : null}>
          {loading ? <Loading /> : logs[0] ? <ul className="log-list"><CheckinCard clientId={client.id} log={logs[0]} previous={logs[1]} staff open /></ul> : <Empty>No check-ins yet.</Empty>}
        </Card>
        <Card title="Private notes" actions={<span className="muted small">Only coaches see these</span>}>
          <TextArea label="Notes" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="Injury history, preferences, what motivates them…" />
          <Button
            size="sm"
            busy={busy}
            disabled={text === (notes.data?.text ?? "")}
            onClick={() => run(() => setDoc(doc(db, "clientNotes", client.id), { text, updatedAt: serverTimestamp() }, { merge: true }), "Notes saved")}
          >
            Save notes
          </Button>
        </Card>
      </div>
      <div>
        <Card title="Weight trend" actions={<button type="button" className="link" onClick={() => onTab("progress")}>Progress</button>}>
          {loading ? <Loading /> : <LineChart points={weights} unit={unit} goal={meta?.goalWeight ?? i?.goalWeight ?? null} label="Weight" />}
        </Card>
        <Card title="Goals" actions={<button type="button" className="link" onClick={() => onTab("profile")}>Full profile</button>}>
          <dl className="details">
            <div className="span-all"><dt>Main goal</dt><dd className="prose">{i?.primaryGoal || client.goals || "—"}</dd></div>
            {i?.eventDate && <div><dt>Event date</dt><dd>{fmtDate(i.eventDate, { month: "long", day: "numeric", year: "numeric" })}</dd></div>}
            {i?.whyNow && <div className="span-all"><dt>Why now</dt><dd className="prose">{i.whyNow}</dd></div>}
            <div className="span-all"><dt>Injuries / limitations</dt><dd className="prose">{i?.injuries || "None listed"}</dd></div>
          </dl>
          {!i?.completedAt && <p className="banner small">This client hasn't filled in their intake questionnaire yet. It's on their Profile page in the portal.</p>}
        </Card>
      </div>
    </div>
  );
}

function ProgressTab({ client, meta, logs, loading }: { client: UserProfile; meta: ClientMeta | null; logs: MetricsLog[]; loading: boolean }) {
  if (loading) return <Loading />;
  return (
    <>
      <Card title="Progress over time">
        <ProgressCharts logs={logs} goalWeight={meta?.goalWeight ?? client.intake?.goalWeight ?? null} />
      </Card>
      <Card title="Compare photos">
        <PhotoCompare logs={logs} />
      </Card>
    </>
  );
}

function ProfileTab({ client, meta, ob }: { client: UserProfile; meta: ClientMeta | null; ob: Onboarding }) {
  const i = client.intake;
  const unit = i?.unit ?? "lb";
  const rows: [string, string | null | undefined][] = [
    ["Age", ageFrom(i?.birthDate)?.toString()],
    ["Height", feetInches(i?.heightIn)],
    ["Starting weight", i?.startWeight != null ? `${i.startWeight} ${unit}` : null],
    ["Goal weight", i?.goalWeight != null ? `${i.goalWeight} ${unit}` : null],
    ["Event date", i?.eventDate ? fmtDate(i.eventDate, { month: "long", day: "numeric", year: "numeric" }) : null],
    ["Experience", i?.experience],
    ["Training days / week", i?.trainingDays?.toString()],
    ["Trains at", i?.trainingLocation],
    ["Occupation", i?.occupation],
    ["Emergency contact", client.emergencyContact],
  ];
  const long: [string, string | null | undefined][] = [
    ["Main goal", i?.primaryGoal || client.goals],
    ["Why now", i?.whyNow],
    ["Injuries / limitations", i?.injuries],
    ["Medical conditions / medications", i?.medical],
    ["Diet & food preferences", i?.diet],
  ];
  return (
    <div className="grid-2">
      <PortalAccessCard client={client} />
      <OnboardingCard client={client} ob={ob} />
      <CoachingSettings clientId={client.id} meta={meta} />
      <Card title="Intake questionnaire" actions={i?.completedAt ? <span className="muted small">Completed {fmtDate(i.completedAt, { month: "short", day: "numeric", year: "numeric" })}</span> : <Badge status="requested">Not completed</Badge>}>
        <dl className="details">
          {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || "—"}</dd></div>)}
          {long.map(([k, v]) => <div key={k} className="span-all"><dt>{k}</dt><dd className="prose">{v || "—"}</dd></div>)}
          <div><dt>Joined portal</dt><dd>{fmtDate(client.createdAt, { month: "long", day: "numeric", year: "numeric" })}</dd></div>
        </dl>
      </Card>
    </div>
  );
}

function CoachingSettings({ clientId, meta }: { clientId: string; meta: ClientMeta | null }) {
  const [run, busy] = useAction();
  const [status, setStatus] = useState<ClientStatus | "">("");
  const [program, setProgram] = useState("");
  const [startDate, setStartDate] = useState("");
  const [day, setDay] = useState<Weekday>("mon");
  const [goal, setGoal] = useState("");
  const [tags, setTags] = useState("");
  useEffect(() => {
    setStatus(meta?.status ?? "");
    setProgram(meta?.program ?? "");
    setStartDate(meta?.startDate ?? "");
    setDay(meta?.checkInDay ?? "mon");
    setGoal(meta?.goalWeight != null ? String(meta.goalWeight) : "");
    setTags((meta?.tags ?? []).join(", "));
  }, [meta]);

  async function save() {
    await run(
      () =>
        setDoc(
          doc(db, "clientMeta", clientId),
          {
            status: status || "active",
            program: program.trim(),
            startDate: startDate || null,
            checkInDay: day,
            goalWeight: num(goal),
            tags: tags.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 12),
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        ),
      "Coaching details saved",
    );
  }

  return (
    <Card title="Coaching details" actions={<span className="muted small">The client sees their program and check-in day</span>}>
      <div className="form-grid">
        <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value as ClientStatus)}>
          <option value="">Automatic (onboarding until intake is done)</option>
          {CLIENT_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </Select>
        <TextInput label="Program / package" value={program} onChange={(e) => setProgram(e.target.value)} maxLength={120} placeholder="e.g. 16-week wedding prep" list="program-ideas" />
        <TextInput label="Coaching start date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        <Select label="Weekly check-in day" value={day} onChange={(e) => setDay(e.target.value as Weekday)}>
          {WEEKDAYS.map((d) => <option key={d} value={d}>{WEEKDAY_LABEL[d]}</option>)}
        </Select>
        <TextInput label="Goal weight" type="number" step="0.1" min={0} value={goal} onChange={(e) => setGoal(e.target.value)} hint="Overrides the client's own goal on charts" />
        <TextInput label="Tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="wedding, online, knee" hint="Separate with commas" />
      </div>
      <datalist id="program-ideas">
        {["Online coaching", "In-person training (Vancouver, WA)", "Wedding prep", "Weight loss", "Bodybuilding", "Nutrition coaching"].map((p) => <option key={p} value={p} />)}
      </datalist>
      <Button busy={busy} onClick={save}>Save details</Button>
    </Card>
  );
}

function WorkoutsTab({ clientId, clientName }: { clientId: string; clientName: string }) {
  const [assignOpen, setAssignOpen] = useState(false);
  const [run] = useAction();
  const [exportRun, exporting] = useAction();
  const exportAs = (kind: "print" | "csv") => exportRun(() => exportProgram(kind, assignments.data, clientName));
  const assignments = useLiveQuery<Assignment>(() => query(collection(db, "assignments"), where("clientId", "==", clientId), orderBy("dueDate", "desc"), limit(50)), [clientId]);
  const logs = useLiveQuery<WorkoutLog>(() => query(collection(db, "users", clientId, "workoutLogs"), orderBy("date", "desc"), limit(30)), [clientId]);
  return (
    <>
      <Card
        title="Assigned workouts"
        actions={
          <>
            {assignments.data.length > 0 && <ExportButtons busy={exporting} onPrint={() => exportAs("print")} onCsv={() => exportAs("csv")} />}
            <Button size="sm" onClick={() => setAssignOpen(true)}>Assign workout</Button>
          </>
        }
      >
        {assignments.data.length > 0 && <p className="muted small">Export includes the workouts still to do (or all of them, if everything's done).</p>}
        {assignments.loading ? (
          <Loading />
        ) : assignments.data.length === 0 ? (
          <Empty>Nothing assigned yet.</Empty>
        ) : (
          <ul className="simple-list">
            {assignments.data.map((a) => (
              <li key={a.id}>
                <Link to={`/workouts/${a.workoutId}`}>{a.workoutTitle ?? "Workout"}</Link>
                <span className="muted small">{a.dueDate ? `due ${fmtDate(a.dueDate)}` : "any time"}</span>
                {a.completedAt ? <Badge status="completed">done {fmtDate(a.completedAt)}</Badge> : <Badge status="requested">to do</Badge>}
                <button type="button" className="icon-btn" aria-label="Remove assignment" onClick={() => window.confirm("Remove this assignment?") && run(() => deleteDoc(doc(db, "assignments", a.id)), "Assignment removed")}>×</button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Workout log" actions={<Link className="btn btn-primary btn-sm" to={`/clients/${clientId}/log`}>Log a workout</Link>}>
        {logs.loading ? <Loading /> : <WorkoutLogList clientId={clientId} logs={logs.data} staff />}
      </Card>
      <AssignWorkoutModal open={assignOpen} onClose={() => setAssignOpen(false)} clientId={clientId} />
    </>
  );
}

function NutritionTab({ clientId, clientName }: { clientId: string; clientName: string }) {
  const [editing, setEditing] = useState<NutritionPlan | null | undefined>(undefined);
  const plans = useLiveQuery<NutritionPlan>(() => query(collection(db, "nutritionPlans"), where("clientId", "==", clientId), orderBy("updatedAt", "desc")), [clientId]);
  const logs = useLiveQuery<NutritionLog>(() => query(collection(db, "users", clientId, "nutritionLogs"), orderBy("date", "desc"), limit(30)), [clientId]);
  return (
    <>
      <Card title="Nutrition plans" actions={<Button size="sm" onClick={() => setEditing(null)}>New plan</Button>}>
        <p className="muted small">Choose <strong>Macros (IIFYM)</strong> for daily targets, or <strong>Meal plan by the gram</strong> to spell out every food.</p>
        {plans.loading ? (
          <Loading />
        ) : plans.data.length === 0 ? (
          <Empty>No plan yet.</Empty>
        ) : (
          plans.data.map((p) => (
            <details key={p.id} className="disclosure" open={p.active}>
              <summary>
                {p.title} <Badge status={p.active ? "active" : "canceled"}>{p.active ? "active" : "inactive"}</Badge>
                <span className="muted small"> · {STYLE_LABEL[p.style ?? "macros"]} · updated {fmtDate(p.updatedAt)}</span>
              </summary>
              <NutritionPlanView plan={p} />
              <div className="btn-row">
                <Button size="sm" variant="secondary" onClick={() => setEditing(p)}>Edit plan</Button>
                <ExportButtons onPrint={() => printNutritionPlan(p, clientName)} onCsv={() => downloadNutritionCsv(p, clientName)} />
              </div>
            </details>
          ))
        )}
      </Card>
      <Card title="Meal log">
        {logs.loading ? <Loading /> : <NutritionLogList clientId={clientId} logs={logs.data} staff />}
      </Card>
      <NutritionPlanModal open={editing !== undefined} onClose={() => setEditing(undefined)} clientId={clientId} plan={editing} />
    </>
  );
}

function SessionsTab({ clientId }: { clientId: string }) {
  const { uid } = useSignedIn();
  const [bookOpen, setBookOpen] = useState(false);
  const sessions = useLiveQuery<Session>(() => query(collection(db, "sessions"), where("clientId", "==", clientId), orderBy("start", "desc"), limit(50)), [clientId]);
  const now = Date.now();
  const upcoming = sessions.data.filter((s) => s.start.toMillis() >= now).reverse();
  const past = sessions.data.filter((s) => s.start.toMillis() < now);
  return (
    <>
      <Card title="Upcoming" actions={<Button size="sm" onClick={() => setBookOpen(true)}>Book session</Button>}>
        {sessions.loading ? <Loading /> : <SessionList sessions={upcoming} viewer="staff" showTrainer empty="Nothing coming up." />}
      </Card>
      <Card title="History">{sessions.loading ? <Loading /> : <SessionList sessions={past} viewer="staff" showTrainer empty="No past sessions." />}</Card>
      <BookModal open={bookOpen} onClose={() => setBookOpen(false)} trainerId={uid} clientId={clientId} />
    </>
  );
}

function BillingTab({ clientId }: { clientId: string }) {
  const [open, setOpen] = useState(false);
  const [run, busy] = useAction();
  const invoices = useLiveQuery<Invoice>(() => query(collection(db, "invoices"), where("clientId", "==", clientId), orderBy("stripeCreated", "desc"), limit(50)), [clientId]);
  const subs = useLiveQuery<Subscription>(() => query(collection(db, "subscriptions"), where("clientId", "==", clientId)), [clientId]);
  const plans = useLiveQuery<BillingPlan>(() => query(collection(db, "billingPlans")), []);
  const planName = (id: string | null) => plans.data.find((p) => p.id === id)?.name ?? "Membership";
  return (
    <>
      <CreditsCard clientId={clientId} />
      <Card
        title="Memberships"
        actions={
          <Button size="sm" variant="secondary" busy={busy} onClick={() => run(() => call("syncBilling", { clientId }), "Up to date with Stripe")}>
            Refresh from Stripe
          </Button>
        }
      >
        <MembershipTier clientId={clientId} subs={subs.data} plans={plans.data} />
        {subs.loading ? (
          <Loading />
        ) : subs.data.length === 0 ? null : (
          <ul className="simple-list">
            {subs.data.map((s) => (
              <li key={s.id}>
                <strong>{planName(s.planId)}</strong>
                <Badge status={s.status} />
                <span className="muted small">
                  {s.status === "canceled" ? "Ended" : s.cancelAtPeriodEnd ? "Ends" : "Renews"} {fmtDate(s.currentPeriodEnd, { month: "short", day: "numeric", year: "numeric" })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Invoices" actions={<Button size="sm" onClick={() => setOpen(true)}>New invoice</Button>}>
        {invoices.loading ? <Loading /> : <InvoiceTable invoices={invoices.data} staff />}
      </Card>
      <InvoiceModal open={open} onClose={() => setOpen(false)} clientId={clientId} />
    </>
  );
}

const REASON_LABEL: Record<CreditEntry["reason"], string> = {
  plan_payment: "Payment",
  session_booked: "Session booked",
  session_refund: "Credit returned",
  manual_adjustment: "Adjusted",
};

function CreditsCard({ clientId }: { clientId: string }) {
  const { credits } = useCredits(clientId);
  const [run, busy] = useAction();
  const [change, setChange] = useState("1");
  const [note, setNote] = useState("");
  const ledger = useLiveQuery<CreditEntry>(
    () => query(collection(db, "creditLedger"), where("clientId", "==", clientId), orderBy("createdAt", "desc"), limit(30)),
    [clientId],
  );
  const n = Number(change);
  const valid = Number.isInteger(n) && n !== 0 && note.trim().length > 0;

  async function adjust() {
    const ok = await run(() => call("adjustCredits", { clientId, change: n, note: note.trim() }), n > 0 ? `Added ${n} credit${n === 1 ? "" : "s"}` : `Removed ${-n} credit${n === -1 ? "" : "s"}`);
    if (ok) {
      setNote("");
      setChange("1");
    }
  }

  return (
    <Card title="Session credits">
      <div className="credits-stat"><span className="credits-num">{credits}</span><span className="credits-label">credit{credits === 1 ? "" : "s"} left</span></div>
      <div className="row adjust-row">
        <TextInput label="Add (+) or remove (−)" type="number" min={-100} max={100} step={1} value={change} onChange={(e) => setChange(e.target.value)} />
        <TextInput label="Reason" className="grow" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Free intro session" maxLength={300} />
        <Button busy={busy} disabled={!valid} onClick={adjust}>Apply</Button>
      </div>
      {ledger.loading ? (
        <Loading />
      ) : ledger.data.length === 0 ? (
        <Empty>No credit history yet.</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Date</th><th>What</th><th className="num">Change</th><th className="num">Balance</th></tr>
            </thead>
            <tbody>
              {ledger.data.map((e) => (
                <tr key={e.id}>
                  <td>{fmtDate(e.createdAt, { month: "short", day: "numeric", year: "numeric" })}</td>
                  <td>{REASON_LABEL[e.reason] ?? e.reason}{e.note ? <span className="muted"> — {e.note}</span> : null}</td>
                  <td className="num">{e.change > 0 ? `+${e.change}` : e.change}</td>
                  <td className="num">{e.balanceAfter}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

/** Trainer/admin controls: assign or change a client's membership tier, end or resume it. */
function MembershipTier({ clientId, subs, plans }: { clientId: string; subs: Subscription[]; plans: BillingPlan[] }) {
  const assignment = useLiveDoc<MembershipAssignment>(`membershipAssignments/${clientId}`);
  const [run, busy] = useAction();
  const tiers = plans.filter((p) => p.mode === "subscription" && p.active).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  // Same choice as the backend: the newest current subscription.
  const currentSubs = subs
    .filter((s) => CURRENT_SUB_STATUSES.includes(s.status))
    .sort((a, b) => (b.stripeCreated?.toMillis() ?? 0) - (a.stripeCreated?.toMillis() ?? 0));
  const current = currentSubs[0];
  const pending = !current && assignment.data?.status === "pending" ? assignment.data : null;
  const currentPlanId = current?.planId ?? pending?.planId ?? "";
  const [tier, setTier] = useState("");
  useEffect(() => setTier(currentPlanId), [currentPlanId]);

  const tierName = (id: string) => plans.find((p) => p.id === id)?.name ?? "Membership";

  async function assign() {
    if (!tier) return;
    const label = tierName(tier);
    const msg = current
      ? `Move this client to ${label}? Their card on file is charged the new price from their next renewal.`
      : `Set this client up with ${label}? They'll get an email asking them to add a card; it's charged automatically each period after that.`;
    if (!window.confirm(msg)) return;
    await act(() => call("assignMembership", { clientId, planId: tier }), current ? `Moved to ${label}` : `${label} assigned — the client has been asked to add a card`);
  }

  /** Runs a tier action, then refreshes this client's billing from Stripe so the page shows what Stripe has. */
  async function act(fn: () => Promise<unknown>, success: string) {
    const ok = await run(fn, success);
    if (ok !== undefined) await call("syncBilling", { clientId }).catch((err) => console.warn("Billing refresh failed", err));
  }

  if (assignment.loading) return <Loading />;
  if (tiers.length === 0) {
    return <p className="muted small">No membership tiers yet. An admin can add them under Billing → Packages & memberships.</p>;
  }
  return (
    <div className="stack tier-box">
      {currentSubs.length > 1 && (
        <p className="error-note">
          This client has {currentSubs.length} active memberships in Stripe. Changes here apply to the newest one ({tierName(current!.planId ?? "")}). End the
          extra one in Stripe (Customers → this client → Subscriptions → Cancel) so they aren't charged twice.
        </p>
      )}
      {pending && (
        <p className="banner">
          <strong>{tierName(pending.planId)}</strong> assigned — waiting for the client to add a card.
        </p>
      )}
      <div className="row">
        <Select label={current ? "Change tier" : "Assign a membership tier"} className="grow" value={tier} onChange={(e) => setTier(e.target.value)}>
          <option value="">Choose a tier…</option>
          {tiers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.priceDisplay ? ` — ${p.priceDisplay}` : ""}
            </option>
          ))}
        </Select>
        <Button busy={busy} disabled={!tier || tier === currentPlanId} onClick={assign}>
          {current ? "Change tier" : pending ? "Assign instead" : "Assign"}
        </Button>
      </div>
      <div className="row">
        {current && !current.cancelAtPeriodEnd && (
          <Button
            variant="ghost"
            size="sm"
            busy={busy}
            onClick={() =>
              window.confirm("End this membership at the end of the current billing period? Unused credits stay on the account.") &&
              act(() => call("setMembershipEnding", { clientId, ending: true }), "Membership will end at the end of this period")
            }
          >
            End membership
          </Button>
        )}
        {current?.cancelAtPeriodEnd && (
          <Button variant="secondary" size="sm" busy={busy} onClick={() => act(() => call("setMembershipEnding", { clientId, ending: false }), "Membership will keep renewing")}>
            Keep membership (undo ending)
          </Button>
        )}
        {pending && (
          <Button variant="ghost" size="sm" busy={busy} onClick={() => act(() => call("setMembershipEnding", { clientId, ending: true }), "Assignment withdrawn")}>
            Withdraw
          </Button>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ onboarding (coach view)

type Onboarding = ReturnType<typeof useOnboarding>;

function OnboardingCard({ client, ob }: { client: UserProfile; ob: Onboarding }) {
  const [view, setView] = useState<Agreement | null>(null);
  const [recording, setRecording] = useState(false);
  const waivers = ob.agreements.filter((a) => a.type === "waiver");
  return (
    <Card title="Onboarding & waiver" actions={ob.loading ? null : ob.complete ? <Badge status="active">Complete</Badge> : <Badge status="requested">{ob.doneCount}/{ob.steps.length} done</Badge>}>
      {ob.loading ? (
        <Loading />
      ) : (
        <div className="stack">
          <ul className="ob-checklist">
            {ob.steps.map((s) => (
              <li key={s.id} className={s.done ? "is-done" : ""}>
                <span aria-hidden="true">{s.done ? "✓" : "○"}</span> {s.label}
                {!s.required && <span className="muted small"> (recommended)</span>}
              </li>
            ))}
          </ul>
          <div>
            <h3 className="h-sm">Liability waiver</h3>
            {ob.waiver ? (
              <p>
                {ob.waiver.method === "paper" ? "Signed on paper by " : "Signed by "}
                <strong>{ob.waiver.signedName}</strong> on {ob.waiver.method === "paper" ? fmtDate(ob.waiver.signedOn, { month: "short", day: "numeric", year: "numeric" }) : signedStamp(ob.waiver.agreedAt)} (v{ob.waiver.version}).{" "}
                <button type="button" className="link" onClick={() => setView(ob.waiver)}>View / print</button>
              </p>
            ) : (
              <>
                <p className="error-note">
                  {ob.oldWaiver ? `Signed an older version (v${ob.oldWaiver.version}) but not the current one.` : "Not signed."}{" "}
                  {client.managed ? "Print it for them to sign, then record it here." : "They can't book sessions until they sign it from their Getting started page, or you record a paper copy."}
                </p>
                <div className="btn-row">
                  <Button size="sm" variant="ghost" onClick={() => printBlankWaiver(displayNameOf(client))}>Print waiver to sign</Button>
                  <Button size="sm" variant="ghost" onClick={() => setRecording(true)}>Record paper waiver</Button>
                </div>
              </>
            )}
            {waivers.length > 1 && (
              <p className="muted small">
                Earlier signatures: {waivers.filter((w) => w.id !== ob.waiver?.id).map((w) => (
                  <button key={w.id} type="button" className="link" onClick={() => setView(w)}>v{w.version} ({fmtDate(w.agreedAt)})</button>
                ))}
              </p>
            )}
          </div>
          <div>
            <h3 className="h-sm">Health screening</h3>
            {ob.health ? <HealthAnswers health={ob.health} /> : <p className="muted">Not completed yet.</p>}
          </div>
        </div>
      )}
      <SignedWaiverModal agreement={view} onClose={() => setView(null)} clientName={displayNameOf(client)} />
      <PaperWaiverModal open={recording} client={client} onClose={() => setRecording(false)} />
    </Card>
  );
}

/** Records a waiver the client signed on paper. Keep the paper copy too. */
function PaperWaiverModal({ open, client, onClose }: { open: boolean; client: UserProfile; onClose: () => void }) {
  const { uid, profile } = useSignedIn();
  const [run, busy] = useAction();
  const [name, setName] = useState(displayNameOf(client));
  const [date, setDate] = useState(isoDay());
  const [confirm, setConfirm] = useState(false);
  async function save() {
    const ok = await run(async () => {
      await setDoc(doc(db, "users", client.id, "agreements", `waiver-${WAIVER_VERSION}`), {
        type: "waiver",
        version: WAIVER_VERSION,
        title: WAIVER_TITLE,
        text: docToText(WAIVER_TITLE, WAIVER),
        signedName: name.trim(),
        email: client.email ?? null,
        method: "paper",
        signedOn: date,
        recordedBy: uid,
        recordedByName: displayNameOf(profile).slice(0, 80),
        agreedAt: serverTimestamp(),
      });
      return true;
    }, "Paper waiver recorded");
    if (ok) onClose();
  }
  return (
    <Modal
      title="Record a paper waiver"
      open={open}
      onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button busy={busy} disabled={!confirm || name.trim().length < 3 || !date} onClick={save}>Record waiver</Button></>}
    >
      <div className="stack">
        <p className="muted small" style={{ margin: 0 }}>For a client who signed the printed waiver (version {WAIVER_VERSION}). Keep the signed paper copy with your records. This can't be edited afterwards.</p>
        <TextInput label="Name as signed" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
        <TextInput label="Date signed" type="date" value={date} max={isoDay()} onChange={(e) => setDate(e.target.value)} />
        <label className="checkbox ob-agree"><input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} /> I have the signed paper copy of this version of the waiver.</label>
      </div>
    </Modal>
  );
}
