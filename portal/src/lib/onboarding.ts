import { collection, limit, orderBy, query, where } from "firebase/firestore";
import { db } from "../firebase";
import { useLiveQuery } from "./useFirestore";
import { PACKET_VERSION, WAIVER_VERSION } from "../content/onboarding";
import type { Agreement, MetricsLog, UserProfile } from "../types";

export type StepId = "packet" | "health" | "waiver" | "intake" | "baseline";
export interface Step {
  id: StepId;
  label: string;
  done: boolean;
  /** Required before onboarding counts as complete. */
  required: boolean;
}

export const STEP_LABEL: Record<StepId, string> = {
  packet: "Read the welcome packet",
  health: "Health screening",
  waiver: "Sign the liability waiver",
  intake: "Coaching questionnaire",
  baseline: "Baseline check-in",
};

/** Onboarding status for a client, from their signed agreements, intake and check-ins. */
export function useOnboarding(uid: string | null, profile: Pick<UserProfile, "intake"> | null | undefined) {
  const agreements = useLiveQuery<Agreement>(() => (uid ? query(collection(db, "users", uid, "agreements"), orderBy("agreedAt", "desc")) : null), [uid]);
  const checkins = useLiveQuery<MetricsLog>(() => (uid ? query(collection(db, "users", uid, "metrics"), where("weekly", "==", true), limit(1)) : null), [uid]);
  const list = agreements.data;
  const packet = list.find((a) => a.type === "packet" && a.version === PACKET_VERSION) ?? null;
  const anyPacket = list.find((a) => a.type === "packet") ?? null;
  const waiver = list.find((a) => a.type === "waiver" && a.version === WAIVER_VERSION) ?? null;
  const oldWaiver = waiver ? null : list.find((a) => a.type === "waiver") ?? null;
  const health = list.find((a) => a.type === "health") ?? null;
  const steps: Step[] = [
    { id: "packet", label: STEP_LABEL.packet, done: !!anyPacket, required: true },
    { id: "health", label: STEP_LABEL.health, done: !!health, required: true },
    { id: "waiver", label: STEP_LABEL.waiver, done: !!waiver, required: true },
    { id: "intake", label: STEP_LABEL.intake, done: !!profile?.intake?.completedAt, required: true },
    { id: "baseline", label: STEP_LABEL.baseline, done: checkins.data.length > 0, required: false },
  ];
  const required = steps.filter((s) => s.required);
  return {
    loading: agreements.loading || checkins.loading,
    error: agreements.error,
    steps,
    doneCount: steps.filter((s) => s.done).length,
    complete: required.every((s) => s.done),
    allDone: steps.every((s) => s.done),
    packet: packet ?? anyPacket,
    packetOutdated: !!anyPacket && !packet,
    waiver,
    oldWaiver,
    health,
    healthFlag: !!health && Object.values(health.answers ?? {}).some(Boolean),
    agreements: list,
  };
}
