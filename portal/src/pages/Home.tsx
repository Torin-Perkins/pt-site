import { DayTargets } from "../components/NutritionPlanView";
import { useOnboarding } from "../lib/onboarding";
import { Link } from "react-router";
import { collection, limit, orderBy, query, Timestamp, where } from "firebase/firestore";
import { db } from "../firebase";
import { useSignedIn } from "../auth";
import { useLiveDoc, useLiveQuery } from "../lib/useFirestore";
import { displayNameOf, fmtDate, money } from "../lib/format";
import { Card, Empty, ExportButtons, Loading, PageHeader, useAction } from "../components/ui";
import { exportProgram } from "../lib/planExports";
import { useAppSettings } from "../lib/settings";
import { useClients, useCredits, useRecentCheckins } from "../lib/data";
import { SessionList } from "../components/Sessions";
import { WEEKDAY_LABEL, checkinSchedule, needsReview } from "../lib/checkins";
import { isStaffRole, type ClientMeta, type MetricsLog, type MembershipAssignment, type Assignment, type Invoice, type NutritionPlan, type Session } from "../types";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default function Home() {
  const { role } = useSignedIn();
  return isStaffRole(role) ? <StaffHome /> : <ClientHome />;
}

function firstName(name: string) {
  return name.includes("@") ? "" : name.split(" ")[0];
}

function ClientHome() {
  const { uid, profile, user } = useSignedIn();
  const name = firstName(displayNameOf(profile ?? { email: user.email }));
  const { credits } = useCredits(uid);
  const { billing } = useAppSettings();
  const offer = useLiveDoc<MembershipAssignment>(`membershipAssignments/${uid}`);
  const ob = useOnboarding(uid, profile);
  // Fixed at mount so the query isn't rebuilt every render.
  const now = Timestamp.now();

  const sessions = useLiveQuery<Session>(
    () => query(collection(db, "sessions"), where("clientId", "==", uid), where("start", ">=", now), orderBy("start"), limit(10)),
    [uid],
  );
  const assignments = useLiveQuery<Assignment>(
    () => query(collection(db, "assignments"), where("clientId", "==", uid), orderBy("dueDate"), limit(50)),
    [uid],
  );
  const plans = useLiveQuery<NutritionPlan>(
    () => query(collection(db, "nutritionPlans"), where("clientId", "==", uid), orderBy("updatedAt", "desc"), limit(5)),
    [uid],
  );
  const invoices = useLiveQuery<Invoice>(
    () => query(collection(db, "invoices"), where("clientId", "==", uid), orderBy("stripeCreated", "desc"), limit(20)),
    [uid],
  );
  const meta = useLiveDoc<ClientMeta>(`clientMeta/${uid}`);
  const lastCheckin = useLiveQuery<MetricsLog>(() => query(collection(db, "users", uid, "metrics"), orderBy("date", "desc"), limit(1)), [uid]);
  const schedule = checkinSchedule(meta.data, lastCheckin.data[0]);
  const newFeedback = lastCheckin.data[0]?.trainerComment ? lastCheckin.data[0] : null;

  const upcoming = sessions.data.filter((s) => s.status === "confirmed" || s.status === "requested");
  const todo = assignments.data.filter((a) => !a.completedAt);
  const [exportRun, exporting] = useAction();
  const plan = plans.data.find((p) => p.active);
  const open = invoices.data.filter((i) => i.status === "open");

  return (
    <>
      <PageHeader title={`${greeting()}${name ? `, ${name}` : ""}`} subtitle="Here's what's coming up." />
      {billing && offer.data?.status === "pending" && (
        <div className="banner">
          Your coach set you up with the <strong>{offer.data.planName}</strong> membership. <Link to="/billing">Add your card to start</Link>
        </div>
      )}
      {!ob.loading && !ob.complete && (
        <section className="onboard-callout">
          <div>
            <h2>{ob.doneCount === 0 ? "Welcome! Let's get you set up" : "Finish getting started"}</h2>
            <p>
              {ob.doneCount === 0
                ? "A few quick steps (about 10 minutes): welcome packet, health screening, waiver and coaching questionnaire."
                : `${ob.steps.filter((s) => s.required && !s.done).length} step${ob.steps.filter((s) => s.required && !s.done).length === 1 ? "" : "s"} to go.`}{" "}
              {!ob.waiver && "You can book sessions once the waiver is signed."}
            </p>
            <div className="ob-progress-bar"><span style={{ width: `${Math.round((ob.doneCount / ob.steps.length) * 100)}%` }} /></div>
          </div>
          <Link className="btn btn-primary" to="/onboarding">{ob.doneCount === 0 ? "Start" : "Continue"}</Link>
        </section>
      )}
      {billing && open.length > 0 && (
        <div className="banner">
          You have {open.length} open invoice{open.length > 1 ? "s" : ""} ({money(open.reduce((n, i) => n + i.amountRemaining, 0), open[0].currency)}).{" "}
          <Link to="/billing">View & pay</Link>
        </div>
      )}
      {!lastCheckin.loading && !ob.loading && ob.complete && (
        <section className={`checkin-callout checkin-${schedule.state}`}>
          <div>
            <h2>
              {schedule.state === "done"
                ? "You're checked in for this week"
                : schedule.state === "due"
                  ? "Your weekly check-in is due today"
                  : schedule.state === "overdue"
                    ? "Your weekly check-in is overdue"
                    : "Send your first weekly check-in"}
            </h2>
            <p>
              {schedule.state === "done"
                ? `Next one: ${fmtDate(schedule.nextDate, { weekday: "long", month: "short", day: "numeric" })}.`
                : `Weight, measurements, photos and how your week went. Check-ins are every ${WEEKDAY_LABEL[schedule.day]}.`}
              {newFeedback && <> Your coach replied to your last check-in.</>}
            </p>
          </div>
          <div className="row">
            {schedule.state !== "done" && <Link className="btn btn-primary" to="/checkin">Check in now</Link>}
            <Link className="btn btn-secondary" to="/progress">My progress</Link>
          </div>
        </section>
      )}
      <div className="grid-2">
        <Card
          title="Upcoming sessions"
          actions={
            <>
              {billing && (
                <Link to="/billing" className="credits-pill" title="Session credits">
                  <strong>{credits}</strong> credit{credits === 1 ? "" : "s"}
                </Link>
              )}
              <Link className="btn btn-secondary btn-sm" to="/schedule">Book a session</Link>
            </>
          }
        >
          {sessions.loading ? <Loading /> : <SessionList sessions={upcoming} viewer="client" showTrainer empty="Nothing booked yet." />}
        </Card>
        <Card
          title="Your workouts"
          actions={
            <>
              {todo.length > 0 && <ExportButtons busy={exporting} onPrint={() => exportRun(() => exportProgram("print", todo))} onCsv={() => exportRun(() => exportProgram("csv", todo))} />}
              <Link className="link" to="/workouts">Library</Link>
            </>
          }
        >
          {assignments.loading ? (
            <Loading />
          ) : todo.length === 0 ? (
            <Empty>No workouts assigned right now. Browse the library any time.</Empty>
          ) : (
            <ul className="simple-list">
              {todo.slice(0, 6).map((a) => (
                <li key={a.id}>
                  <Link to={`/workouts/${a.workoutId}?assignment=${a.id}`}>{a.workoutTitle ?? "Workout"}</Link>
                  <span className="muted small">{a.dueDate ? `due ${fmtDate(a.dueDate)}` : "any time"}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Nutrition" actions={<Link className="link" to="/nutrition">Open plan</Link>}>
          {plans.loading ? (
            <Loading />
          ) : plan ? (
            <>
              <p className="lead-sm">{plan.title}</p>
              <DayTargets plan={plan} />
            </>
          ) : (
            <Empty>Your coach hasn't shared a nutrition plan yet.</Empty>
          )}
        </Card>
        <Card title="Log today">
          <div className="quick-actions">
            <Link className="btn btn-secondary" to="/log/workout">Log a workout</Link>
            <Link className="btn btn-secondary" to="/log?tab=nutrition&new=1">Log meals</Link>
            <Link className="btn btn-secondary" to="/checkin">Weekly check-in</Link>
          </div>
        </Card>
      </div>
    </>
  );
}

export function MacroRow({ plan }: { plan: NutritionPlan }) {
  const items = [
    ["Calories", plan.dailyCalories, ""],
    ["Protein", plan.macros?.proteinG, "g"],
    ["Carbs", plan.macros?.carbsG, "g"],
    ["Fat", plan.macros?.fatG, "g"],
    ["Water", plan.hydrationOz, "oz"],
  ].filter(([, v]) => v != null && v !== "");
  if (!items.length) return null;
  return (
    <dl className="stats">
      {items.map(([label, v, unit]) => (
        <div key={label as string} className="stat">
          <dt>{label}</dt>
          <dd>
            {v as number}
            <small>{unit}</small>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function StaffHome() {
  const { uid, profile, user } = useSignedIn();
  const name = firstName(displayNameOf(profile ?? { email: user.email }));
  const now = Timestamp.now();
  const requests = useLiveQuery<Session>(
    () => query(collection(db, "sessions"), where("trainerId", "==", uid), where("status", "==", "requested"), orderBy("start"), limit(30)),
    [uid],
  );
  const upcoming = useLiveQuery<Session>(
    () => query(collection(db, "sessions"), where("trainerId", "==", uid), where("start", ">=", now), orderBy("start"), limit(30)),
    [uid],
  );
  const past = useLiveQuery<Session>(
    () => query(collection(db, "sessions"), where("trainerId", "==", uid), where("start", "<", now), orderBy("start", "desc"), limit(20)),
    [uid],
  );
  // Newest check-ins across all clients; the unreviewed ones are the coach's to-do list.
  const recentCheckins = useRecentCheckins();
  const clients = useClients();
  const nameOf = (id: string) => displayNameOf(clients.data.find((c) => c.id === id));
  const toReview = recentCheckins.data.filter(needsReview);
  const confirmed = upcoming.data.filter((s) => s.status === "confirmed");
  const pendingRequests = requests.data.filter((s) => s.start.toMillis() > Date.now());
  const toClose = past.data.filter((s) => s.status === "confirmed");

  return (
    <>
      <PageHeader title={`${greeting()}${name ? `, ${name}` : ""}`} subtitle="Your requests and sessions at a glance." />
      <div className="grid-2">
        <Card title={`Check-ins to review${toReview.length ? ` (${toReview.length})` : ""}`} actions={<Link className="link" to="/clients">All clients</Link>}>
          {recentCheckins.loading ? (
            <Loading />
          ) : recentCheckins.error ? (
            <p className="muted small">Couldn't load check-ins: {recentCheckins.error}</p>
          ) : toReview.length === 0 ? (
            <Empty>All caught up.</Empty>
          ) : (
            <ul className="simple-list">
              {toReview.slice(0, 10).map((l) => {
                const cid = l.clientId;
                return (
                  <li key={`${cid}-${l.id}`}>
                    <Link to={`/clients/${cid}?tab=checkins`}>{nameOf(cid)}</Link>
                    <span className="muted small">{fmtDate(l.date)}{l.weight != null ? ` · ${l.weight}${l.unit ?? "lb"}` : ""}</span>
                    {l.questions ? <span className="badge badge-warn">Has a question</span> : null}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card title={`Session requests${pendingRequests.length ? ` (${pendingRequests.length})` : ""}`}>
          {requests.loading ? <Loading /> : <SessionList sessions={pendingRequests} viewer="staff" showClient empty="No requests waiting." />}
        </Card>
        <Card title="Coming up" actions={<Link className="link" to="/schedule">Full schedule</Link>}>
          {upcoming.loading ? <Loading /> : <SessionList sessions={confirmed.slice(0, 8)} viewer="staff" showClient empty="No confirmed sessions." />}
        </Card>
        {toClose.length > 0 && (
          <Card title="Needs wrapping up">
            <p className="muted small">Mark these as completed or no-show.</p>
            <SessionList sessions={toClose} viewer="staff" showClient />
          </Card>
        )}
        <Card title="Shortcuts">
          <div className="quick-actions">
            <Link className="btn btn-secondary" to="/workouts/new">New workout</Link>
            <Link className="btn btn-secondary" to="/clients">Clients</Link>
            <Link className="btn btn-secondary" to="/schedule/availability">Availability</Link>
            <Link className="btn btn-secondary" to="/billing">Billing</Link>
          </div>
        </Card>
      </div>
    </>
  );
}
