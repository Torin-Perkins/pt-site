import { Link } from "react-router";
import { collection, limit, orderBy, query } from "firebase/firestore";
import { db } from "../../firebase";
import { useSignedIn } from "../../auth";
import { useLiveDoc, useLiveQuery } from "../../lib/useFirestore";
import { fmtDate } from "../../lib/format";
import { WEEKDAY_LABEL, checkinSchedule, measurement, signed } from "../../lib/checkins";
import { Card, ErrorNote, Loading, PageHeader } from "../../components/ui";
import { CheckinList, PhotoCompare } from "../../components/Checkins";
import { ProgressCharts } from "../../components/Progress";
import type { ClientMeta, MetricsLog } from "../../types";

export default function MyProgress() {
  const { uid, profile } = useSignedIn();
  const meta = useLiveDoc<ClientMeta>(`clientMeta/${uid}`);
  const logs = useLiveQuery<MetricsLog>(() => query(collection(db, "users", uid, "metrics"), orderBy("date", "desc"), limit(200)), [uid]);
  const schedule = checkinSchedule(meta.data, logs.data[0]);
  const goal = meta.data?.goalWeight ?? profile?.intake?.goalWeight ?? null;

  const weighed = logs.data.filter((l) => l.weight != null);
  const unit = weighed[0]?.unit ?? profile?.intake?.unit ?? "lb";
  const start = profile?.intake?.startWeight ?? weighed[weighed.length - 1]?.weight ?? null;
  const waists = logs.data.map((l) => measurement(l, "waistIn")).filter((v): v is number => v != null);

  return (
    <>
      <PageHeader
        title="My progress"
        subtitle={meta.data?.program ? `${meta.data.program} · check-ins every ${WEEKDAY_LABEL[schedule.day]}` : `Check-ins every ${WEEKDAY_LABEL[schedule.day]}`}
        actions={<Link className="btn btn-primary" to="/checkin">{schedule.state === "done" ? "New check-in" : "Check in now"}</Link>}
      />
      {schedule.state !== "done" && (
        <div className="banner">
          {schedule.state === "due" ? "Your weekly check-in is due today." : schedule.state === "overdue" ? `Your check-in was due ${fmtDate(schedule.dueDate)}.` : `Your first check-in is ${fmtDate(schedule.nextDate)}.`}{" "}
          <Link to="/checkin">Check in now</Link>
        </div>
      )}
      {logs.error && <ErrorNote>{logs.error}</ErrorNote>}
      {logs.loading ? (
        <Loading />
      ) : (
        <>
          <dl className="stats stats-cards">
            <div className="stat">
              <dt>Current weight</dt>
              <dd>{weighed[0]?.weight ?? "—"}{weighed[0] && <small>{unit}</small>}</dd>
              {weighed[0] && start != null && <p className="stat-note">{signed(weighed[0].weight! - start)}{unit} since you started</p>}
            </div>
            {goal != null && (
              <div className="stat">
                <dt>Goal</dt>
                <dd>{goal}<small>{unit}</small></dd>
                {weighed[0] && <p className="stat-note">{Math.abs(weighed[0].weight! - goal) < 0.05 ? "You made it!" : `${Math.abs(weighed[0].weight! - goal).toFixed(1)}${unit} to go`}</p>}
              </div>
            )}
            <div className="stat">
              <dt>Waist</dt>
              <dd>{waists[0] ?? "—"}{waists.length > 0 && <small>in</small>}</dd>
              {waists.length > 1 && <p className="stat-note">{signed(waists[0] - waists[waists.length - 1])}in since you started</p>}
            </div>
            <div className="stat">
              <dt>Check-ins</dt>
              <dd>{logs.data.length}</dd>
              <p className="stat-note">{schedule.state === "done" ? `next ${fmtDate(schedule.nextDate)}` : "keep them coming"}</p>
            </div>
          </dl>
          <Card title="Progress over time">
            <ProgressCharts logs={logs.data} goalWeight={goal} />
          </Card>
          <Card title="Photos">
            <PhotoCompare logs={logs.data} />
          </Card>
          <Card title="Check-in history">
            <CheckinList clientId={uid} logs={logs.data} staff={false} empty="No check-ins yet. Send your first one to start tracking your progress." />
          </Card>
        </>
      )}
    </>
  );
}
