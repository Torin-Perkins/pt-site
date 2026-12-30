import type { Timestamp } from "firebase/firestore";

export type Role = "admin" | "trainer" | "client";
export const isStaffRole = (r: Role | null | undefined) => r === "admin" || r === "trainer";

export interface UserProfile {
  id: string;
  email: string | null;
  displayName: string | null;
  role?: Role;
  phone?: string;
  goals?: string;
  emergencyContact?: string;
  photoURL?: string | null;
  intake?: Intake;
  timezone?: string;
  claimsUpdatedAt?: Timestamp;
  createdAt?: Timestamp;
  deleted?: boolean;
  /** Added by a coach and has no portal login yet (until they accept an invite). */
  managed?: boolean;
  addedBy?: string;
  /** Latest portal invite. */
  invite?: { email?: string; sentAt?: Timestamp; expiresAt?: Timestamp; acceptedAt?: Timestamp | null };
}

export interface TrainerProfile {
  id: string;
  displayName: string;
  bio?: string;
  specialties?: string[];
  active: boolean;
}

export interface Exercise {
  name: string;
  sets?: number | null;
  reps?: string;
  weight?: string;
  restSec?: number | null;
  notes?: string;
  videoUrl?: string;
}

export interface Workout {
  id: string;
  title: string;
  description?: string;
  category?: string;
  level?: string;
  durationMin?: number | null;
  equipment?: string[];
  exercises: Exercise[];
  published: boolean;
  createdBy: string;
  updatedAt?: Timestamp;
}

export interface Assignment {
  id: string;
  clientId: string;
  trainerId: string;
  workoutId: string;
  workoutTitle?: string;
  dueDate?: string | null;
  notes?: string;
  completedAt?: Timestamp | null;
  completedLogId?: string | null;
  clientNote?: string;
}

export interface Macros {
  proteinG?: number | null;
  carbsG?: number | null;
  fatG?: number | null;
  fiberG?: number | null;
}

/** One food in a by-the-gram meal plan. Macros are stored per 100 g so the plan keeps its numbers even if the food list changes. */
export interface PlanFood {
  name: string;
  grams: number;
  kcal100: number;
  p100: number;
  c100: number;
  f100: number;
}

export interface Meal {
  name: string;
  time?: string;
  /** Macros style: meal ideas. Meal plan style: notes for the meal. */
  description?: string;
  /** Meal plan style only. */
  foods?: PlanFood[];
}

/** The rest-day version of a plan whose `split` is on. The plan's own fields are the training day. */
export interface RestDay {
  dailyCalories?: number | null;
  macros?: Macros;
  meals?: Meal[];
}
export type DayType = "training" | "rest";

/** "macros": targets the client hits however they like (IIFYM). "mealPlan": exact foods by the gram. */
export type NutritionStyle = "macros" | "mealPlan";

/** A coach's saved food (per 100 g). */
export interface FoodItem {
  id: string;
  name: string;
  kcal100: number;
  p100: number;
  c100: number;
  f100: number;
  createdBy?: string;
  updatedAt?: Timestamp;
}

export interface NutritionPlan {
  id: string;
  clientId: string;
  trainerId: string;
  title: string;
  active: boolean;
  /** Missing on older plans, which are all macros style. */
  style?: NutritionStyle;
  /** Separate training-day and rest-day versions. When on, the fields below are the training day and `restDay` the rest day. */
  split?: boolean;
  restDay?: RestDay | null;
  dailyCalories?: number | null;
  macros?: Macros;
  hydrationOz?: number | null;
  guidelines?: string;
  meals?: Meal[];
  supplements?: string[];
  startDate?: string | null;
  updatedAt?: Timestamp;
}

export interface LoggedSet {
  reps?: string;
  weight?: string;
  /** Ticked off during a coached session. */
  done?: boolean;
}
export interface LoggedExercise {
  name: string;
  sets: LoggedSet[];
  /** What was prescribed, e.g. "3 × 10 · 20 lb" (coach-logged sessions). */
  target?: string;
  notes?: string;
}

interface LogBase {
  id: string;
  date: string;
  notes?: string;
  trainerComment?: string;
  reviewedBy?: string;
  reviewedAt?: Timestamp;
  createdAt?: Timestamp;
}

export interface WorkoutLog extends LogBase {
  title: string;
  /** Set when a coach logged it (e.g. during a session). */
  loggedBy?: string;
  loggedByName?: string;
  sessionId?: string | null;
  status?: "in_progress" | "completed";
  workoutId?: string | null;
  assignmentId?: string | null;
  durationMin?: number | null;
  rpe?: number | null;
  exercises: LoggedExercise[];
}

export interface NutritionLog extends LogBase {
  meals: { name: string; description?: string; calories?: number | null; proteinG?: number | null }[];
  totals?: { calories?: number | null; proteinG?: number | null; carbsG?: number | null; fatG?: number | null };
  waterOz?: number | null;
}

/** Body measurements in inches. */
export interface Measurements {
  chestIn?: number | null;
  waistIn?: number | null;
  hipsIn?: number | null;
  armIn?: number | null;
  thighIn?: number | null;
}
export const MEASUREMENTS: { key: keyof Measurements; label: string }[] = [
  { key: "chestIn", label: "Chest" },
  { key: "waistIn", label: "Waist" },
  { key: "hipsIn", label: "Hips" },
  { key: "armIn", label: "Arm" },
  { key: "thighIn", label: "Thigh" },
];

/** 1–10 ratings on the weekly check-in. */
export type RatingKey = "energy" | "sleepQuality" | "stress" | "hunger" | "digestion" | "trainingAdherence" | "nutritionAdherence";
export const RATINGS: { key: RatingKey; label: string; low: string; high: string; lowerIsBetter?: boolean }[] = [
  { key: "trainingAdherence", label: "Stuck to training", low: "Not at all", high: "100%" },
  { key: "nutritionAdherence", label: "Stuck to nutrition", low: "Not at all", high: "100%" },
  { key: "energy", label: "Energy", low: "Drained", high: "Great" },
  { key: "sleepQuality", label: "Sleep quality", low: "Poor", high: "Great" },
  { key: "stress", label: "Stress", low: "Calm", high: "Very stressed", lowerIsBetter: true },
  { key: "hunger", label: "Hunger", low: "Never hungry", high: "Always hungry", lowerIsBetter: true },
  { key: "digestion", label: "Digestion", low: "Poor", high: "Great" },
];

export type Pose = "front" | "side" | "back";
export const POSES: Pose[] = ["front", "side", "back"];

/**
 * A check-in (users/{uid}/metrics). Weekly check-ins have the full set;
 * older quick check-ins only have weight/waist/hips/sleep/energy/mood.
 */
export interface MetricsLog extends LogBase {
  weekly?: boolean;
  weight?: number | null;
  unit?: "lb" | "kg";
  bodyFatPct?: number | null;
  measurements?: Measurements;
  /** Older check-ins kept these at the top level. */
  waistIn?: number | null;
  hipsIn?: number | null;
  ratings?: Partial<Record<RatingKey, number>>;
  sleepHours?: number | null;
  stepsAvg?: number | null;
  wins?: string;
  struggles?: string;
  questions?: string;
  /** Storage paths of progress photos. */
  photos?: Partial<Record<Pose, string>>;
  /** Set when a coach entered the check-in for the client. */
  enteredBy?: string;
  enteredByName?: string;
  energy?: number | null;
  mood?: number | null;
  symptoms?: string[];
}

/** The client's onboarding questionnaire (users/{uid}.intake). */
export interface Intake {
  birthDate?: string | null;
  heightIn?: number | null;
  unit?: "lb" | "kg";
  startWeight?: number | null;
  goalWeight?: number | null;
  primaryGoal?: string;
  eventDate?: string | null;
  experience?: string;
  trainingDays?: number | null;
  trainingLocation?: string;
  injuries?: string;
  medical?: string;
  diet?: string;
  occupation?: string;
  whyNow?: string;
  completedAt?: Timestamp | null;
}

export type ClientStatus = "onboarding" | "active" | "paused" | "archived";
export const CLIENT_STATUSES: { id: ClientStatus; label: string }[] = [
  { id: "onboarding", label: "Onboarding" },
  { id: "active", label: "Active" },
  { id: "paused", label: "Paused" },
  { id: "archived", label: "Archived" },
];

/** Coach-managed coaching details (clientMeta/{clientId}); the client can read it. */
export interface ClientMeta {
  id: string;
  status?: ClientStatus;
  program?: string;
  startDate?: string | null;
  checkInDay?: Weekday;
  tags?: string[];
  goalWeight?: number | null;
  updatedAt?: Timestamp;
}

export type SessionStatus = "requested" | "confirmed" | "declined" | "cancelled" | "completed" | "no_show";

export interface Session {
  id: string;
  clientId: string;
  clientName: string | null;
  trainerId: string;
  trainerName: string | null;
  start: Timestamp;
  end: Timestamp;
  status: SessionStatus;
  clientNote?: string | null;
  trainerNote?: string | null;
  cancelReason?: string | null;
  lateCancellation?: boolean;
  invoiceId?: string | null;
  creditUsed?: boolean;
  creditRefunded?: boolean;
}

export interface TimeWindow {
  start: string;
  end: string;
}
export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export interface Availability {
  timezone: string;
  weekly: Partial<Record<Weekday, TimeWindow[]>>;
  blackoutDates?: string[];
  minNoticeHours?: number;
  maxDaysAhead?: number;
  cancellationWindowHours?: number;
  acceptingRequests?: boolean;
  /** Sessions may start every 15, 30 or 60 minutes. */
  slotStepMinutes?: 15 | 30 | 60;
}

export interface Invoice {
  id: string;
  clientId: string | null;
  number: string | null;
  status: "draft" | "open" | "paid" | "void" | "uncollectible" | null;
  currency: string;
  total: number;
  amountDue: number;
  amountPaid: number;
  amountRemaining: number;
  description: string | null;
  lines: { description: string | null; amount: number }[];
  hostedInvoiceUrl: string | null;
  invoicePdf: string | null;
  dueDate: Timestamp | null;
  sessionId: string | null;
  stripeCreated?: Timestamp;
}

export interface Subscription {
  id: string;
  clientId: string | null;
  planId: string | null;
  status: string;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: Timestamp | null;
  stripeCreated?: Timestamp | null;
}

export interface BillingPlan {
  id: string;
  name: string;
  description?: string;
  priceDisplay?: string;
  /** Stripe product (prod_…); checkout charges its current default price. */
  stripeProductId?: string;
  /** Older plans: a fixed Stripe price (price_…). Used only when there's no product. */
  stripePriceId?: string;
  mode: "payment" | "subscription";
  active: boolean;
  sort?: number;
  /** Session credits added per payment (each renewal, for a membership). */
  sessionCredits?: number;
}

export interface CreditEntry {
  id: string;
  clientId: string;
  change: number;
  balanceAfter: number;
  reason: "plan_payment" | "session_booked" | "session_refund" | "manual_adjustment";
  note: string | null;
  sessionId: string | null;
  invoiceId: string | null;
  planId: string | null;
  createdAt?: Timestamp;
}

/** Subscription statuses that count as "has a membership". */
export const CURRENT_SUB_STATUSES = ["active", "trialing", "past_due", "incomplete"];

/** A membership tier a coach assigned (membershipAssignments/{clientId}). */
export interface MembershipAssignment {
  id: string;
  clientId: string;
  planId: string;
  planName: string;
  status: "pending" | "active" | "withdrawn";
  assignedBy: string;
}

/** users/{uid}/agreements/{id}: signed onboarding records. Write-once. */
export type AgreementType = "packet" | "health" | "waiver";
export interface Agreement {
  id: string;
  type: AgreementType;
  version: string;
  agreedAt: Timestamp;
  /** Waiver: the exact text signed, and the typed signature. */
  title?: string;
  text?: string;
  signedName?: string;
  email?: string | null;
  userAgent?: string;
  /** Health screening. */
  answers?: Record<string, boolean>;
  details?: string;
  clearance?: "not_needed" | "have" | "will_get" | "declined";
  emergencyContact?: string;
  /** A paper waiver a coach recorded: the date it was signed and who recorded it. */
  method?: "paper";
  signedOn?: string;
  recordedBy?: string;
  recordedByName?: string;
}
