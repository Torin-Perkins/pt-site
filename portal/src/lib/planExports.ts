/** Print/PDF and spreadsheet (CSV) exports of training and meal plans. */
import { downloadCsv, esc, fileSlug, openPrintWindow, printPage, type Cell } from "./exporting";
import { dayOf, foodTotals, mealTotals, planTotals, r0, r1 } from "./foods";
import { fmtDate } from "./format";
import type { DayType, Exercise, Macros, Meal, NutritionPlan, Workout } from "../types";

// ------------------------------------------------------------ training

export interface ProgramItem {
  workout: Workout;
  /** From an assignment: due date and the coach's note. */
  dueDate?: string | null;
  note?: string;
}

const restText = (s?: number | null) => (s ? (s >= 60 && s % 60 === 0 ? `${s / 60} min` : `${s}s`) : "");
const workoutMeta = (w: Workout) => [w.category, w.level, w.durationMin ? `${w.durationMin} min` : null].filter(Boolean).join(" · ");

function exerciseRows(ex: Exercise[]): string {
  return ex
    .map(
      (e, i) =>
        `<tr><td class="n">${i + 1}</td><td><strong>${esc(e.name)}</strong>${e.videoUrl ? ` <a href="${esc(e.videoUrl)}">(video)</a>` : ""}</td><td class="n">${esc(e.sets ?? "")}</td><td>${esc(e.reps)}</td><td>${esc(e.weight)}</td><td>${esc(restText(e.restSec))}</td><td>${esc(e.notes)}</td></tr>`,
    )
    .join("");
}

function workoutHtml(item: ProgramItem, heading: "h1" | "h2"): string {
  const w = item.workout;
  const meta = [workoutMeta(w), item.dueDate ? `Due ${fmtDate(item.dueDate, { weekday: "short", month: "short", day: "numeric" })}` : null].filter(Boolean).join(" · ");
  return `<div class="section">
<${heading}>${esc(w.title)}</${heading}>
${meta ? `<p class="meta">${esc(meta)}</p>` : ""}
${item.note ? `<p class="note">${esc(item.note)}</p>` : ""}
${w.description ? `<p>${esc(w.description)}</p>` : ""}
${w.equipment?.length ? `<p class="meta">Equipment: ${esc(w.equipment.join(", "))}</p>` : ""}
<table><thead><tr><th class="n">#</th><th>Exercise</th><th class="n">Sets</th><th>Reps</th><th>Weight</th><th>Rest</th><th>Notes</th></tr></thead>
<tbody>${exerciseRows(w.exercises ?? [])}</tbody></table>
</div>`;
}

/** One workout, or a client's whole program, as a printable page. */
export function printWorkouts(items: ProgramItem[], opts: { title?: string; clientName?: string; win?: Window | null } = {}) {
  if (items.length === 1 && !opts.title) {
    printPage(items[0].workout.title, (opts.clientName ? `<p class="sub">For ${esc(opts.clientName)}</p>` : "") + workoutHtml(items[0], "h1"), opts.win);
    return;
  }
  const title = opts.title ?? "Training program";
  printPage(
    [opts.clientName, title].filter(Boolean).join(" - "),
    `<h1>${esc(title)}</h1>${opts.clientName ? `<p class="sub">For ${esc(opts.clientName)} · ${items.length} workout${items.length === 1 ? "" : "s"}</p>` : ""}${items.map((i) => workoutHtml(i, "h2")).join("")}`,
    opts.win,
  );
}

export function workoutRows(items: ProgramItem[]): Cell[][] {
  const rows: Cell[][] = [["Workout", "Due", "Coach note", "#", "Exercise", "Sets", "Reps", "Weight", "Rest (sec)", "Notes", "Video"]];
  for (const { workout: w, dueDate, note } of items) {
    (w.exercises ?? []).forEach((e, i) => rows.push([w.title, dueDate ?? "", note ?? "", i + 1, e.name, e.sets ?? "", e.reps ?? "", e.weight ?? "", e.restSec ?? "", e.notes ?? "", e.videoUrl ?? ""]));
    if (!w.exercises?.length) rows.push([w.title, dueDate ?? "", note ?? "", "", "", "", "", "", "", "", ""]);
  }
  return rows;
}

export function downloadWorkoutsCsv(items: ProgramItem[], name: string) {
  downloadCsv(fileSlug(name), workoutRows(items));
}

// ------------------------------------------------------------ nutrition

const DAY_NAME: Record<DayType, string> = { training: "Training day", rest: "Rest day" };
const days = (plan: NutritionPlan): DayType[] => (plan.split ? ["training", "rest"] : ["training"]);
const isMealPlan = (plan: NutritionPlan) => plan.style === "mealPlan";

function targetsHtml(cal?: number | null, m?: Macros, water?: number | null): string {
  const t: [string, string][] = [];
  if (cal) t.push(["Calories", `${cal}`]);
  if (m?.proteinG) t.push(["Protein", `${m.proteinG} g`]);
  if (m?.carbsG) t.push(["Carbs", `${m.carbsG} g`]);
  if (m?.fatG) t.push(["Fat", `${m.fatG} g`]);
  if (m?.fiberG) t.push(["Fiber", `${m.fiberG} g`]);
  if (water) t.push(["Water", `${water} oz`]);
  return t.length ? `<div class="targets">${t.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join("")}</div>` : "";
}

function mealHtml(meal: Meal, byGram: boolean): string {
  const head = `<h3>${esc(meal.name)}${meal.time ? ` <span class="meta">· ${esc(meal.time)}</span>` : ""}</h3>`;
  if (!byGram || !meal.foods?.length) return `<div class="section">${head}${meal.description ? `<p>${esc(meal.description)}</p>` : ""}</div>`;
  const t = mealTotals(meal);
  return `<div class="section">${head}${meal.description ? `<p class="meta">${esc(meal.description)}</p>` : ""}
<table><thead><tr><th>Food</th><th class="n">Amount</th><th class="n">Calories</th><th class="n">Protein</th><th class="n">Carbs</th><th class="n">Fat</th></tr></thead>
<tbody>${meal.foods
    .map((f) => {
      const ft = foodTotals(f);
      return `<tr><td>${esc(f.name)}</td><td class="n">${r0(f.grams)} g</td><td class="n">${r0(ft.kcal)}</td><td class="n">${r1(ft.p)} g</td><td class="n">${r1(ft.c)} g</td><td class="n">${r1(ft.f)} g</td></tr>`;
    })
    .join("")}</tbody>
<tfoot><tr><td>Meal total</td><td></td><td class="n">${r0(t.kcal)}</td><td class="n">${r1(t.p)} g</td><td class="n">${r1(t.c)} g</td><td class="n">${r1(t.f)} g</td></tr></tfoot></table></div>`;
}

export function printNutritionPlan(plan: NutritionPlan, clientName?: string) {
  const byGram = isMealPlan(plan);
  const body = days(plan)
    .map((d) => {
      const day = dayOf(plan, d);
      const total = byGram ? planTotals(day.meals) : null;
      const dayTotal =
        total && day.meals.some((m) => m.foods?.length)
          ? `<p class="meta"><strong>Day total from the meals:</strong> ${r0(total.kcal)} calories · ${r1(total.p)} g protein · ${r1(total.c)} g carbs · ${r1(total.f)} g fat</p>`
          : "";
      return `${plan.split ? `<h2>${DAY_NAME[d]}</h2>` : ""}${targetsHtml(day.dailyCalories, day.macros, plan.hydrationOz)}${day.meals.length ? `${plan.split ? "" : "<h2>Meals</h2>"}${day.meals.map((m) => mealHtml(m, byGram)).join("")}${dayTotal}` : ""}`;
    })
    .join("");
  const extras = [
    plan.guidelines ? `<h2>Guidelines</h2><p style="white-space:pre-wrap">${esc(plan.guidelines)}</p>` : "",
    plan.supplements?.length ? `<h2>Supplements</h2><ul>${plan.supplements.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` : "",
  ].join("");
  const sub = [clientName ? `For ${clientName}` : null, byGram ? "Meal plan by the gram" : "Macro targets", plan.startDate ? `Starting ${fmtDate(plan.startDate, { month: "long", day: "numeric", year: "numeric" })}` : null]
    .filter(Boolean)
    .join(" · ");
  printPage([clientName, plan.title].filter(Boolean).join(" - "), `<h1>${esc(plan.title)}</h1><p class="sub">${esc(sub)}</p>${body}${extras}`);
}

export function nutritionRows(plan: NutritionPlan): Cell[][] {
  const rows: Cell[][] = [];
  const split = Boolean(plan.split);
  rows.push(["Plan", plan.title]);
  rows.push(["Style", isMealPlan(plan) ? "Meal plan by the gram" : "Macros"]);
  if (plan.startDate) rows.push(["Start date", plan.startDate]);
  if (plan.hydrationOz) rows.push(["Water (oz/day)", plan.hydrationOz]);
  rows.push([]);
  rows.push(["Day", "Target", "Calories", "Protein (g)", "Carbs (g)", "Fat (g)", "Fiber (g)"]);
  for (const d of days(plan)) {
    const day = dayOf(plan, d);
    rows.push([split ? DAY_NAME[d] : "Every day", "Daily target", day.dailyCalories ?? "", day.macros?.proteinG ?? "", day.macros?.carbsG ?? "", day.macros?.fatG ?? "", day.macros?.fiberG ?? ""]);
  }
  rows.push([]);
  if (isMealPlan(plan)) {
    rows.push(["Day", "Meal", "Time", "Food", "Grams", "Calories", "Protein (g)", "Carbs (g)", "Fat (g)"]);
    for (const d of days(plan)) {
      const label = split ? DAY_NAME[d] : "Every day";
      const day = dayOf(plan, d);
      for (const m of day.meals) {
        for (const f of m.foods ?? []) {
          const t = foodTotals(f);
          rows.push([label, m.name, m.time ?? "", f.name, r0(f.grams), r0(t.kcal), r1(t.p), r1(t.c), r1(t.f)]);
        }
        const t = mealTotals(m);
        rows.push([label, m.name, m.time ?? "", "Meal total", "", r0(t.kcal), r1(t.p), r1(t.c), r1(t.f)]);
      }
      const t = planTotals(day.meals);
      rows.push([label, "Day total", "", "", "", r0(t.kcal), r1(t.p), r1(t.c), r1(t.f)]);
    }
  } else {
    rows.push(["Day", "Meal", "Time", "Ideas"]);
    for (const d of days(plan)) for (const m of dayOf(plan, d).meals) rows.push([split ? DAY_NAME[d] : "Every day", m.name, m.time ?? "", m.description ?? ""]);
  }
  if (plan.guidelines) rows.push([], ["Guidelines", plan.guidelines]);
  if (plan.supplements?.length) rows.push([], ["Supplements", plan.supplements.join("; ")]);
  return rows;
}

export function downloadNutritionCsv(plan: NutritionPlan, clientName?: string) {
  downloadCsv(fileSlug(clientName, plan.title), nutritionRows(plan));
}

// ------------------------------------------------------------ programs from assignments

/** Loads the workouts behind a client's assignments (open ones, or all if none are open). */
export async function loadProgram(assignments: { workoutId: string; dueDate?: string | null; notes?: string; completedAt?: unknown }[]): Promise<ProgramItem[]> {
  const { doc, getDoc } = await import("firebase/firestore");
  const { db } = await import("../firebase");
  const open = assignments.filter((a) => !a.completedAt);
  const list = [...(open.length ? open : assignments)].sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  const items = await Promise.all(
    list.map(async (a): Promise<ProgramItem | null> => {
      const snap = await getDoc(doc(db, "workouts", a.workoutId)).catch(() => null);
      return snap?.exists() ? { workout: { id: snap.id, ...(snap.data() as Omit<Workout, "id">) }, dueDate: a.dueDate, note: a.notes } : null;
    }),
  );
  return items.filter((i) => i !== null);
}

/** Print/PDF or spreadsheet of a client's assigned workouts. */
export async function exportProgram(kind: "print" | "csv", assignments: Parameters<typeof loadProgram>[0], clientName?: string): Promise<boolean> {
  const win = kind === "print" ? openPrintWindow() : null;
  if (kind === "print" && !win) return false;
  const items = await loadProgram(assignments);
  if (!items.length) {
    win?.close();
    throw new Error("None of these workouts could be loaded.");
  }
  if (kind === "print") printWorkouts(items, { title: "Training program", clientName, win });
  else downloadWorkoutsCsv(items, [clientName, "training program"].filter(Boolean).join(" "));
  return true;
}
