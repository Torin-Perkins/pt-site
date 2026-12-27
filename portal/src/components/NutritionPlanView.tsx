import { MacroRow } from "../pages/Home";
import { fmtDate } from "../lib/format";
import { useState } from "react";
import { dayOf, foodTotals, mealTotals, planTotals, r0, r1 } from "../lib/foods";
import type { DayType, Meal, NutritionPlan } from "../types";

export default function NutritionPlanView({ plan }: { plan: NutritionPlan }) {
  const mealPlan = plan.style === "mealPlan";
  const [dayType, setDayType] = useState<DayType>("training");
  const d = dayOf(plan, plan.split ? dayType : "training");
  const dayPlan = { ...plan, dailyCalories: d.dailyCalories, macros: d.macros };
  return (
    <div className="stack">
      <p className="muted small">
        {mealPlan ? "Meal plan by the gram" : "Macros (IIFYM): hit these numbers with foods you choose"}
        {plan.split && " · different training and rest days"}
        {plan.startDate && <> · started {fmtDate(plan.startDate)}</>}
      </p>
      {plan.split && (
        <div className="seg day-tabs" role="group" aria-label="Which day">
          {(["training", "rest"] as DayType[]).map((t) => (
            <button key={t} type="button" className={`seg-btn ${dayType === t ? "is-active" : ""}`} aria-pressed={dayType === t} onClick={() => setDayType(t)}>
              {t === "training" ? "Training day" : "Rest day"}
            </button>
          ))}
        </div>
      )}
      {mealPlan ? <MealPlanTotals meals={d.meals} water={plan.hydrationOz} /> : <MacroRow plan={dayPlan} />}
      {plan.guidelines && (
        <div>
          <h3 className="h-sm">{mealPlan ? "Notes" : "Guidelines"}</h3>
          <p className="prose">{plan.guidelines}</p>
        </div>
      )}
      {mealPlan ? (
        <div className="mp-view">
          {d.meals.map((m, i) => <MealTable key={i} meal={m} />)}
        </div>
      ) : d.meals.length ? (
        <div>
          <h3 className="h-sm">Meals</h3>
          <ul className="meal-plan">
            {d.meals.map((m, i) => (
              <li key={i}>
                <div className="meal-plan-head">
                  <strong>{m.name}</strong>
                  {m.time && <span className="muted small">{m.time}</span>}
                </div>
                {m.description && <p className="prose">{m.description}</p>}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {plan.supplements?.length ? (
        <p className="small"><strong>Supplements:</strong> {plan.supplements.join(", ")}</p>
      ) : null}
    </div>
  );
}

/** Training-day and rest-day targets side by side, for summaries. */
export function DayTargets({ plan }: { plan: NutritionPlan }) {
  if (!plan.split) return <MacroRow plan={plan} />;
  return (
    <div className="day-targets">
      {(["training", "rest"] as DayType[]).map((t) => {
        const d = dayOf(plan, t);
        return (
          <div key={t}>
            <p className="day-targets-label">{t === "training" ? "Training day" : "Rest day"}</p>
            <MacroRow plan={{ ...plan, dailyCalories: d.dailyCalories, macros: d.macros, hydrationOz: null }} />
          </div>
        );
      })}
    </div>
  );
}

function MealPlanTotals({ meals, water }: { meals: Meal[]; water?: number | null }) {
  const t = planTotals(meals);
  return (
    <dl className="stats">
      <div className="stat"><dt>Calories</dt><dd>{r0(t.kcal)}</dd></div>
      <div className="stat"><dt>Protein</dt><dd>{r0(t.p)}<small>g</small></dd></div>
      <div className="stat"><dt>Carbs</dt><dd>{r0(t.c)}<small>g</small></dd></div>
      <div className="stat"><dt>Fat</dt><dd>{r0(t.f)}<small>g</small></dd></div>
      {water != null && <div className="stat"><dt>Water</dt><dd>{water}<small>oz</small></dd></div>}
    </dl>
  );
}

function MealTable({ meal }: { meal: Meal }) {
  const t = mealTotals(meal);
  return (
    <section className="mp-view-meal">
      <header className="mp-view-head">
        <h3>{meal.name}{meal.time && <span className="muted small"> · {meal.time}</span>}</h3>
        <span className="muted small">{r0(t.kcal)} kcal · P {r0(t.p)} · C {r0(t.c)} · F {r0(t.f)}</span>
      </header>
      {meal.foods?.length ? (
        <div className="table-scroll">
          <table className="mp-table mp-table-view">
            <thead>
              <tr><th>Food</th><th className="num">Amount</th><th className="num mp-wide">kcal</th><th className="num mp-wide">Protein</th><th className="num mp-wide">Carbs</th><th className="num mp-wide">Fat</th></tr>
            </thead>
            <tbody>
              {meal.foods.map((x, i) => {
                const ft = foodTotals(x);
                return (
                  <tr key={i}>
                    <td>
                      {x.name}
                      <span className="mp-sub">{r0(ft.kcal)} kcal · P {r1(ft.p)} · C {r1(ft.c)} · F {r1(ft.f)}</span>
                    </td>
                    <td className="num"><strong>{x.grams} g</strong></td>
                    <td className="num mp-wide">{r0(ft.kcal)}</td>
                    <td className="num mp-wide">{r1(ft.p)} g</td>
                    <td className="num mp-wide">{r1(ft.c)} g</td>
                    <td className="num mp-wide">{r1(ft.f)} g</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted small">No foods listed.</p>
      )}
      {meal.description && <p className="prose small">{meal.description}</p>}
    </section>
  );
}
