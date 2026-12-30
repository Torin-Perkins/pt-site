import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { collection, limit, orderBy, query } from "firebase/firestore";
import { db } from "../../firebase";
import { useClients } from "../../lib/data";
import { useLiveDoc, useLiveQuery } from "../../lib/useFirestore";
import { WAIVER_VERSION } from "../../content/onboarding";
import { displayNameOf, fmtDate } from "../../lib/format";
import { checkinSchedule, clientStatus, needsReview, signed, startDateOf, weekNumber, type CheckinState } from "../../lib/checkins";
import { Avatar, Badge, Button, Empty, ErrorNote, Loading, PageHeader } from "../../components/ui";
import { AddClientModal } from "../../components/ClientAccess";
import { CLIENT_STATUSES, type Agreement, type ClientMeta, type ClientStatus, type MetricsLog, type UserProfile } from "../../types";

type Filter = "all" | "review" | "overdue" | "waiver" | ClientStatus;

interface RowState {
  status: ClientStatus;
  review: boolean;
  checkin: CheckinState;
  waiver: boolean;
}

const STATUS_TONE: Record<ClientStatus, string> = { onboarding: "requested", active: "active", paused: "past_due", archived: "canceled" };

export default function ClientList() {
  const clients = useClients();
  const metas = useLiveQuery<ClientMeta>(() => query(collection(db, "clientMeta")), []);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [adding, setAdding] = useState(false);
  // Each row reports its check-in state so the filters can count and hide rows.
  const [rows, setRows] = useState<Record<string, RowState>>({});
  const report = useCallback((id: string, r: RowState) => {
    setRows((prev) => {
      const p = prev[id];
      return p && p.status === r.status && p.review === r.review && p.checkin === r.checkin && p.waiver === r.waiver ? prev : { ...prev, [id]: r };
    });
  }, []);

  const metaById = useMemo(() => new Map(metas.data.map((m) => [m.id, m])), [metas.data]);
  const s = search.trim().toLowerCase();
  const matches = (c: UserProfile) => {
    if (s && !displayNameOf(c).toLowerCase().includes(s) && !c.email?.toLowerCase().includes(s) && !(metaById.get(c.id)?.tags ?? []).some((t) => t.toLowerCase().includes(s))) return false;
    const r = rows[c.id];
    const status = r?.status ?? clientStatus(c, metaById.get(c.id));
    if (filter === "all") return status !== "archived";
    if (filter === "review") return Boolean(r?.review);
    if (filter === "overdue") return r?.checkin === "overdue" && status === "active";
    if (filter === "waiver") return r?.waiver === false && status !== "archived";
    return status === filter;
  };
  const shown = clients.data.filter(matches);
  const count = (f: Filter) =>
    clients.data.filter((c) => {
      const r = rows[c.id];
      const status = r?.status ?? clientStatus(c, metaById.get(c.id));
      if (f === "review") return r?.review;
      if (f === "overdue") return r?.checkin === "overdue" && status === "active";
      if (f === "waiver") return r?.waiver === false && status !== "archived";
      if (f === "all") return status !== "archived";
      return status === f;
    }).length;

  const filters: { id: Filter; label: string }[] = [
    { id: "all", label: "All" },
    { id: "review", label: "Needs review" },
    { id: "overdue", label: "Check-in overdue" },
    { id: "waiver", label: "Waiver missing" },
    ...CLIENT_STATUSES.map((st) => ({ id: st.id as Filter, label: st.label })),
  ];

  return (
    <>
      <PageHeader title="Clients" subtitle="Your roster at a glance. New sign-ups appear here automatically." actions={<Button onClick={() => setAdding(true)}>Add client</Button>} />
      <AddClientModal open={adding} onClose={() => setAdding(false)} />
      <div className="filters filters-wrap">
        <input type="search" placeholder="Search by name, email or tag" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search clients" />
        <div className="chip-tabs" role="tablist" aria-label="Filter clients">
          {filters.map((f) => {
            const n = count(f.id);
            return (
              <button key={f.id} type="button" role="tab" aria-selected={filter === f.id} className={`chip-tab ${filter === f.id ? "is-active" : ""} ${f.id === "review" && n ? "has-alert" : ""}`} onClick={() => setFilter(f.id)}>
                {f.label}
                {n > 0 && <span className="chip-count">{n}</span>}
              </button>
            );
          })}
        </div>
      </div>
      {clients.error && <ErrorNote>{clients.error}</ErrorNote>}
      {clients.loading ? (
        <Loading />
      ) : clients.data.length === 0 ? (
        <Empty>No clients yet. Add one with "Add client", or share the sign-up link: /portal/signup</Empty>
      ) : (
        <>
          {shown.length === 0 && <Empty>No clients match.</Empty>}
          <ul className="roster">
            {clients.data.map((c) => (
              <ClientRow key={c.id} client={c} meta={metaById.get(c.id) ?? null} hidden={!shown.includes(c)} onState={report} />
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** One roster row. Rows stay mounted while filtered out so they keep reporting their state. */
function ClientRow({ client, meta, hidden, onState }: { client: UserProfile; meta: ClientMeta | null; hidden: boolean; onState: (id: string, r: RowState) => void }) {
  const logs = useLiveQuery<MetricsLog>(() => query(collection(db, "users", client.id, "metrics"), orderBy("date", "desc"), limit(8)), [client.id]);
  const status = clientStatus(client, meta);
  const latest = logs.data[0];
  const schedule = checkinSchedule(meta, latest);
  const review = logs.data.some(needsReview);
  const week = weekNumber(startDateOf(client, meta));
  const waiver = useLiveDoc<Agreement>(`users/${client.id}/agreements/waiver-${WAIVER_VERSION}`);
  const hasWaiver = !!waiver.data;
  useEffect(() => {
    if (!logs.loading && !waiver.loading) onState(client.id, { status, review, checkin: schedule.state, waiver: hasWaiver });
  }, [logs.loading, waiver.loading, client.id, status, review, schedule.state, hasWaiver, onState]);

  const weighed = logs.data.filter((l) => l.weight != null);
  const start = client.intake?.startWeight ?? null;
  const unit = weighed[0]?.unit ?? "lb";
  const change = weighed[0] && start != null ? weighed[0].weight! - start : weighed.length > 1 ? weighed[0].weight! - weighed[weighed.length - 1].weight! : null;

  if (hidden) return null;
  return (
    <li>
      <Link to={`/clients/${client.id}${review ? "?tab=checkins" : ""}`} className="roster-row">
        <Avatar name={displayNameOf(client)} />
        <div className="roster-main">
          <div className="roster-name">
            {displayNameOf(client)} <Badge status={STATUS_TONE[status]}>{CLIENT_STATUSES.find((x) => x.id === status)?.label}</Badge>
          </div>
          <div className="muted small">{[meta?.program, week ? `Week ${week}` : null, ...(meta?.tags ?? [])].filter(Boolean).join(" · ") || client.email || client.phone || "Basic client"}</div>
        </div>
        <div className="roster-col">
          <span className="roster-label">Last check-in</span>
          <span>{latest ? fmtDate(latest.date, { month: "short", day: "numeric" }) : "—"}</span>
        </div>
        <div className="roster-col">
          <span className="roster-label">Weight</span>
          <span>
            {weighed[0] ? `${weighed[0].weight}${unit}` : "—"}
            {change != null && Math.abs(change) >= 0.05 && <small className={change < 0 ? "delta delta-good" : "delta"}> {signed(change)}</small>}
          </span>
        </div>
        <div className="roster-flags">
          {review && <span className="badge badge-warn">Review check-in</span>}
          {!review && status === "active" && schedule.state === "overdue" && <span className="badge badge-bad">Overdue</span>}
          {!review && schedule.state === "due" && <span className="badge badge-muted">Due today</span>}
          {!waiver.loading && !hasWaiver && status !== "archived" && <span className="badge badge-bad">No waiver</span>}
          {client.managed && status !== "archived" && <span className="badge badge-muted">{client.invite?.sentAt ? "Invited" : "No login"}</span>}
        </div>
      </Link>
    </li>
  );
}
