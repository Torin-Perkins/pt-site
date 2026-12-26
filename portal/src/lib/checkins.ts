import { WEEKDAYS, type ClientMeta, type ClientStatus, type Measurements, type MetricsLog, type UserProfile, type Weekday } from "../types";
import { addDays, isoDay, toDate } from "./format";

export const WEEKDAY_LABEL: Record<Weekday, string> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};

/** Check-ins are weekly; this is the default day when the coach hasn't picked one. */
export const DEFAULT_CHECKIN_DAY: Weekday = "mon";

/** A measurement from a check-in, including older check-ins that stored waist/hips at the top level. */
export function measurement(log: MetricsLog, key: keyof Measurements): number | null {
  const v = log.measurements?.[key] ?? (key === "waistIn" ? log.waistIn : key === "hipsIn" ? log.hipsIn : null);
  return typeof v === "number" ? v : null;
}

export function clientStatus(user: UserProfile, meta: ClientMeta | null | undefined): ClientStatus {
  return meta?.status ?? (user.intake?.completedAt ? "active" : "onboarding");
}

/** Date the client started coaching ("YYYY-MM-DD"). */
export function startDateOf(user: UserProfile, meta: ClientMeta | null | undefined): string | null {
  if (meta?.startDate) return meta.startDate;
  const d = toDate(user.createdAt);
  return d ? isoDay(d) : null;
}

/** "Week 7" with the coach (week 1 is the first seven days). */
export function weekNumber(start: string | null, today = new Date()): number | null {
  const s = toDate(start);
  if (!s) return null;
  const days = Math.floor((today.getTime() - s.getTime()) / 86_400_000);
  return days < 0 ? null : Math.floor(days / 7) + 1;
}

/** The most recent check-in day on or before `today`. */
function lastDueDay(day: Weekday, today: Date): Date {
  const target = WEEKDAYS.indexOf(day); // Monday = 0
  const todayIdx = (today.getDay() + 6) % 7;
  return addDays(today, -((todayIdx - target + 7) % 7));
}

export type CheckinState = "done" | "due" | "overdue" | "upcoming";

export interface CheckinSchedule {
  state: CheckinState;
  /** The check-in day this state refers to ("YYYY-MM-DD"). */
  dueDate: string;
  /** The next check-in day after today. */
  nextDate: string;
  day: Weekday;
}

/**
 * Where a client stands for this week's check-in. A check-in counts for a
 * check-in day if it was sent within the 3 days before it, or on/after it.
 */
export function checkinSchedule(meta: ClientMeta | null | undefined, latest: MetricsLog | null | undefined, today = new Date()): CheckinSchedule {
  const day = meta?.checkInDay ?? DEFAULT_CHECKIN_DAY;
  const due = lastDueDay(day, today);
  const dueDate = isoDay(due);
  const nextDate = isoDay(addDays(due, 7));
  const windowStart = isoDay(addDays(due, -3));
  const isToday = dueDate === isoDay(today);
  if (latest && latest.date >= windowStart) {
    // Sent for this cycle. If it was sent early for the coming check-in day, that one is covered too.
    return { state: "done", dueDate, nextDate, day };
  }
  if (isToday) return { state: "due", dueDate, nextDate, day };
  // Missed the last check-in day: overdue until the next one comes around.
  return { state: latest || meta?.startDate ? "overdue" : "upcoming", dueDate, nextDate, day };
}

/**
 * Weeks with a check-in, out of the last `weeks` weeks since starting.
 * Returns null when there's nothing to measure yet.
 */
export function checkinCompliance(logs: MetricsLog[], start: string | null, weeks = 8, today = new Date()): { done: number; total: number } | null {
  const s = toDate(start);
  const elapsed = s ? Math.floor((today.getTime() - s.getTime()) / (7 * 86_400_000)) : weeks;
  const total = Math.min(weeks, Math.max(elapsed, 0));
  if (total <= 0) return null;
  let done = 0;
  for (let w = 0; w < total; w++) {
    const end = isoDay(addDays(today, -7 * w));
    const begin = isoDay(addDays(today, -7 * (w + 1) + 1));
    if (logs.some((l) => l.date >= begin && l.date <= end)) done++;
  }
  return { done, total };
}

/** Check-ins oldest first with a numeric value, for charts. */
export function series(logs: MetricsLog[], pick: (l: MetricsLog) => number | null | undefined): { date: string; value: number }[] {
  return logs
    .map((l) => ({ date: l.date, value: pick(l) }))
    .filter((p): p is { date: string; value: number } => typeof p.value === "number" && Number.isFinite(p.value))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** "+1.2" / "−3.4" / "0" */
export function signed(n: number, digits = 1): string {
  const r = Number(n.toFixed(digits));
  if (r === 0) return "0";
  return r > 0 ? `+${r}` : `−${Math.abs(r)}`;
}

/** Age in years from "YYYY-MM-DD". */
export function ageFrom(birthDate: string | null | undefined, today = new Date()): number | null {
  const b = toDate(birthDate ?? null);
  if (!b) return null;
  let age = today.getFullYear() - b.getFullYear();
  const m = today.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < b.getDate())) age--;
  return age >= 0 && age < 120 ? age : null;
}

/** 5'10" from inches. */
export function feetInches(inches: number | null | undefined): string | null {
  if (!inches) return null;
  const ft = Math.floor(inches / 12);
  const inch = Math.round(inches - ft * 12);
  return `${ft}'${inch}"`;
}

export const needsReview = (l: MetricsLog) => !l.reviewedAt;
