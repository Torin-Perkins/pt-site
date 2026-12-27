import { MacroRow } from "../pages/Home";
import { fmtDate } from "../lib/format";
import { foodTotals, mealTotals, planTotals, r0, r1 } from "../lib/foods";
import type { Meal, NutritionPlan } from "../types";

export default function NutritionPlanView({ plan }: { plan: NutritionPlan }) {
  const mealPlan = plan.style === "mealPlan";
  return (
    <div className="stack">
      <p className="muted small">
        {mealPlan ? "Meal plan by the gram" : "Macros (IIFYM): hit these numbers with foods you choose"}
        {plan.startDate && <> · started {fmtDate(plan.startDate)}</>}
      </p>
      {mealPlan ? <MealPlanTotals plan={plan} /> : <MacroRow plan={plan} />}
      {plan.guidelines && (
        <div>
          <h3 className="h-sm">{mealPlan ? "Notes" : "Guidelines"}</h3>
          <p className="prose">{plan.guidelines}</p>
        </div>
      )}
      {mealPlan ? (
        <div className="mp-view">
          {(plan.meals ?? []).map((m, i) => <MealTable key={i} meal={m} />)}
        </div>
      ) : plan.meals?.length ? (
        <div>
          <h3 className="h-sm">Meals</h3>
          <ul className="meal-plan">
            {plan.meals.map((m, i) => (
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

function MealPlanTotals({ plan }: { plan: NutritionPlan }) {
  const t = planTotals(plan.meals ?? []);
  return (
    <dl className="stats">
      <div className="stat"><dt>Calories</dt><dd>{r0(t.kcal)}</dd></div>
      <div className="stat"><dt>Protein</dt><dd>{r0(t.p)}<small>g</small></dd></div>
      <div className="stat"><dt>Carbs</dt><dd>{r0(t.c)}<small>g</small></dd></div>
      <div className="stat"><dt>Fat</dt><dd>{r0(t.f)}<small>g</small></dd></div>
      {plan.hydrationOz != null && <div className="stat"><dt>Water</dt><dd>{plan.hydrationOz}<small>oz</small></dd></div>}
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
