import { useEffect, useId, useMemo, useState } from "react";
import { addDoc, collection, doc, orderBy, query, serverTimestamp, updateDoc } from "firebase/firestore";
import { db } from "../../firebase";
import { useSignedIn } from "../../auth";
import { useLiveQuery } from "../../lib/useFirestore";
import { isoDay, num } from "../../lib/format";
import { BUILT_IN_FOODS, findFood, foodTotals, kcalFromMacros, mealTotals, planTotals, r0, r1, type FoodRef, type Totals } from "../../lib/foods";
import { Button, Checkbox, Modal, TextArea, TextInput, useAction } from "../../components/ui";
import type { DayType, FoodItem, Meal, NutritionPlan, NutritionStyle, PlanFood } from "../../types";

const DEFAULT_MEALS = (): Meal[] => [
  { name: "Breakfast", time: "", description: "", foods: [] },
  { name: "Lunch", time: "", description: "", foods: [] },
  { name: "Dinner", time: "", description: "", foods: [] },
];

export const STYLE_LABEL: Record<NutritionStyle, string> = { macros: "Macros (IIFYM)", mealPlan: "Meal plan by the gram" };
export const DAY_LABEL: Record<DayType, string> = { training: "Training day", rest: "Rest day" };

/** What changes between a training day and a rest day. */
interface DayState {
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
  meals: Meal[];
}
const str = (v?: number | null) => v?.toString() ?? "";
const dayState = (d?: { dailyCalories?: number | null; macros?: { proteinG?: number | null; carbsG?: number | null; fatG?: number | null }; meals?: Meal[] } | null, fallbackMeals = true): DayState => ({
  calories: str(d?.dailyCalories),
  protein: str(d?.macros?.proteinG),
  carbs: str(d?.macros?.carbsG),
  fat: str(d?.macros?.fatG),
  meals: d?.meals?.length ? d.meals.map((m) => ({ ...m, foods: (m.foods ?? []).map((x) => ({ ...x })) })) : fallbackMeals ? DEFAULT_MEALS() : [],
});
const copyDay = (d: DayState): DayState => ({ ...d, meals: d.meals.map((m) => ({ ...m, foods: (m.foods ?? []).map((x) => ({ ...x })) })) });
const isEmptyDay = (d: DayState) => !d.calories && !d.protein && !d.carbs && !d.fat && d.meals.every((m) => !(m.foods?.length) && !m.description?.trim());

function cleanMeals(meals: Meal[], mealPlan: boolean) {
  return meals
    .map((m) => ({
      name: m.name.trim(),
      time: m.time?.trim() ?? "",
      description: m.description?.trim() ?? "",
      foods: mealPlan ? (m.foods ?? []).filter((x) => x.name.trim() && x.grams > 0).map((x) => ({ ...x, name: x.name.trim() })) : [],
    }))
    .filter((m) => m.name || m.description || m.foods.length);
}

/** Targets saved for one day: typed in (macros style) or added up from the meals (meal plan style). */
function dayTargets(d: DayState, mealPlan: boolean) {
  const meals = cleanMeals(d.meals, mealPlan);
  if (mealPlan) {
    const t = planTotals(meals);
    return { dailyCalories: r0(t.kcal) || null, macros: { proteinG: r0(t.p) || null, carbsG: r0(t.c) || null, fatG: r0(t.f) || null }, meals };
  }
  return { dailyCalories: num(d.calories), macros: { proteinG: num(d.protein), carbsG: num(d.carbs), fatG: num(d.fat) }, meals };
}

export default function NutritionPlanModal({ open, onClose, clientId, plan }: { open: boolean; onClose: () => void; clientId: string; plan?: NutritionPlan | null }) {
  const { uid } = useSignedIn();
  const [run, busy] = useAction();
  const [style, setStyle] = useState<NutritionStyle>("macros");
  const [title, setTitle] = useState("");
  const [active, setActive] = useState(true);
  const [startDate, setStartDate] = useState(isoDay());
  const [split, setSplit] = useState(false);
  const [days, setDays] = useState<Record<DayType, DayState>>({ training: dayState(null), rest: dayState(null, false) });
  const [day, setDay] = useState<DayType>("training");
  const [fiber, setFiber] = useState("");
  const [water, setWater] = useState("");
  const [guidelines, setGuidelines] = useState("");
  const [supplements, setSupplements] = useState("");

  useEffect(() => {
    if (!open) return;
    const p = plan;
    setStyle(p?.style ?? "macros");
    setTitle(p?.title ?? "Nutrition plan");
    setActive(p?.active ?? true);
    setStartDate(p?.startDate ?? isoDay());
    setSplit(!!p?.split);
    setDays({ training: dayState(p), rest: dayState(p?.restDay, false) });
    setDay("training");
    setFiber(str(p?.macros?.fiberG));
    setWater(str(p?.hydrationOz));
    setGuidelines(p?.guidelines ?? "");
    setSupplements((p?.supplements ?? []).join(", "));
  }, [open, plan]);

  const key: DayType = split ? day : "training";
  const cur = days[key];
  const setCur = (patch: Partial<DayState>) => setDays((ds) => ({ ...ds, [key]: { ...ds[key], ...patch } }));
  const setMeals = (fn: (m: Meal[]) => Meal[]) => setDays((ds) => ({ ...ds, [key]: { ...ds[key], meals: fn(ds[key].meals) } }));
  const setMeal = (i: number, patch: Partial<Meal>) => setMeals((ms) => ms.map((m, j) => (j === i ? { ...m, ...patch } : m)));
  const totals = planTotals(cur.meals);
  const macroKcal = kcalFromMacros(num(cur.protein), num(cur.carbs), num(cur.fat));

  function turnOnSplit(on: boolean) {
    setSplit(on);
    // Start the rest day as a copy of the training day, ready to trim carbs.
    if (on && isEmptyDay(days.rest)) setDays((ds) => ({ ...ds, rest: copyDay(ds.training) }));
    setDay(on ? "rest" : "training");
  }

  async function save() {
    const mealPlan = style === "mealPlan";
    const training = dayTargets(days.training, mealPlan);
    const rest = split ? dayTargets(days.rest, mealPlan) : null;
    const data = {
      clientId,
      trainerId: uid,
      title: title.trim() || "Nutrition plan",
      style,
      split,
      active,
      startDate: startDate || null,
      dailyCalories: training.dailyCalories,
      macros: { ...training.macros, fiberG: num(fiber) },
      meals: training.meals,
      restDay: rest,
      hydrationOz: num(water),
      guidelines: guidelines.trim(),
      supplements: supplements.split(",").map((s) => s.trim()).filter(Boolean),
      updatedAt: serverTimestamp(),
    };
    const ok = await run(async () => {
      if (plan) await updateDoc(doc(db, "nutritionPlans", plan.id), data);
      else await addDoc(collection(db, "nutritionPlans"), { ...data, createdAt: serverTimestamp() });
      return true;
    }, "Nutrition plan saved");
    if (ok) onClose();
  }

  const dayLabel = split ? `${DAY_LABEL[day]}: ` : "";
  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={plan ? "Edit nutrition plan" : "New nutrition plan"}
      footer={
        <>
          {style === "mealPlan" && <span className="muted">{dayLabel}{r0(totals.kcal)} kcal · P {r0(totals.p)} · C {r0(totals.c)} · F {r0(totals.f)}</span>}
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button busy={busy} onClick={save}>Save plan</Button>
        </>
      }
    >
      <div className="stack">
        <div className="style-pick" role="radiogroup" aria-label="Plan style">
          {(["macros", "mealPlan"] as NutritionStyle[]).map((s) => (
            <button key={s} type="button" role="radio" aria-checked={style === s} className={`style-option ${style === s ? "is-active" : ""}`} onClick={() => setStyle(s)}>
              <strong>{STYLE_LABEL[s]}</strong>
              <span>{s === "macros" ? "Daily calorie and macro targets. The client picks their own foods." : "Exact foods and grams for every meal. Totals add up for you."}</span>
            </button>
          ))}
        </div>
        <div className="form-grid">
          <TextInput label="Title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
          <TextInput label="Start date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </div>
        <Checkbox label="Active (shown to the client as their current plan)" checked={active} onChange={setActive} />
        <Checkbox label="Different plan for training days and rest days" checked={split} onChange={turnOnSplit} />

        {split && (
          <div className="day-switch">
            <div className="seg" role="group" aria-label="Day to edit">
              {(["training", "rest"] as DayType[]).map((d) => (
                <button key={d} type="button" className={`seg-btn ${day === d ? "is-active" : ""}`} aria-pressed={day === d} onClick={() => setDay(d)}>{DAY_LABEL[d]}</button>
              ))}
            </div>
            <Button size="sm" variant="ghost" onClick={() => setDays((ds) => ({ ...ds, [day]: copyDay(ds[day === "rest" ? "training" : "rest"]) }))}>
              Copy from {day === "rest" ? "training day" : "rest day"}
            </Button>
            <span className="muted small">{day === "rest" ? "Usually fewer carbs, same protein." : "Fuel for training days."}</span>
          </div>
        )}

        {style === "macros" ? (
          <>
            <div className="form-grid form-grid-4" key={`m-${day}`}>
              <TextInput label={`${dayLabel}Calories / day`} type="number" min={0} value={cur.calories} onChange={(e) => setCur({ calories: e.target.value })} hint={macroKcal ? `Macros add up to ${macroKcal} kcal` : undefined} />
              <TextInput label="Protein (g)" type="number" min={0} value={cur.protein} onChange={(e) => setCur({ protein: e.target.value })} />
              <TextInput label="Carbs (g)" type="number" min={0} value={cur.carbs} onChange={(e) => setCur({ carbs: e.target.value })} />
              <TextInput label="Fat (g)" type="number" min={0} value={cur.fat} onChange={(e) => setCur({ fat: e.target.value })} />
              <TextInput label="Fiber (g)" type="number" min={0} value={fiber} onChange={(e) => setFiber(e.target.value)} />
              <TextInput label="Water (oz)" type="number" min={0} value={water} onChange={(e) => setWater(e.target.value)} />
            </div>
            <TextArea label="Guidelines" rows={5} value={guidelines} onChange={(e) => setGuidelines(e.target.value)} maxLength={8000} placeholder="Protein at every meal, 2 servings of veg at lunch and dinner…" />
            <fieldset className="fieldset">
              <legend>{dayLabel}Meal structure (optional)</legend>
              {cur.meals.map((m, i) => (
                <div key={i} className="form-grid form-grid-4 meal-edit">
                  <TextInput label="Meal" value={m.name} onChange={(e) => setMeal(i, { name: e.target.value })} />
                  <TextInput label="Time" value={m.time ?? ""} onChange={(e) => setMeal(i, { time: e.target.value })} placeholder="7am" />
                  <TextInput label="Ideas" className="span-2" value={m.description ?? ""} onChange={(e) => setMeal(i, { description: e.target.value })} />
                </div>
              ))}
              <Button size="sm" variant="secondary" onClick={() => setMeals((ms) => [...ms, { name: "Snack", time: "", description: "", foods: [] }])}>Add meal</Button>
            </fieldset>
          </>
        ) : (
          <>
            <MealPlanBuilder key={`b-${split ? day : "training"}`} meals={cur.meals} setMeals={setMeals} totals={totals} dayLabel={split ? DAY_LABEL[day] : undefined} />
            <div className="form-grid">
              <TextInput label="Fiber target (g, optional)" type="number" min={0} value={fiber} onChange={(e) => setFiber(e.target.value)} />
              <TextInput label="Water (oz)" type="number" min={0} value={water} onChange={(e) => setWater(e.target.value)} />
            </div>
            <TextArea label="Notes for the client" rows={4} value={guidelines} onChange={(e) => setGuidelines(e.target.value)} maxLength={8000} placeholder="Weigh food cooked unless it says raw. Swap chicken for turkey or white fish 1:1…" />
          </>
        )}
        <TextInput label="Supplements" value={supplements} onChange={(e) => setSupplements(e.target.value)} placeholder="Creatine 5 g, Vitamin D, Magnesium" />
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ meal plan builder

function useFoodList(): FoodRef[] {
  const mine = useLiveQuery<FoodItem>(() => query(collection(db, "foods"), orderBy("name")), []);
  return useMemo(() => {
    const own = mine.data.map((x) => ({ id: x.id, name: x.name, kcal100: x.kcal100, p100: x.p100, c100: x.c100, f100: x.f100 }));
    const ownNames = new Set(own.map((x) => x.name.toLowerCase()));
    return [...own, ...BUILT_IN_FOODS.filter((x) => !ownNames.has(x.name.toLowerCase()))];
  }, [mine.data]);
}

function MealPlanBuilder({ meals, setMeals, totals, dayLabel }: { meals: Meal[]; setMeals: (fn: (m: Meal[]) => Meal[]) => void; totals: Totals; dayLabel?: string }) {
  const foods = useFoodList();
  const listId = useId();
  const [newFood, setNewFood] = useState<{ meal: number; row: number; name: string } | null>(null);

  const setMeal = (i: number, patch: Partial<Meal>) => setMeals((ms) => ms.map((m, j) => (j === i ? { ...m, ...patch } : m)));
  const setFood = (i: number, r: number, patch: Partial<PlanFood>) =>
    setMeals((ms) => ms.map((m, j) => (j === i ? { ...m, foods: (m.foods ?? []).map((x, k) => (k === r ? { ...x, ...patch } : x)) } : m)));
  const move = (i: number, d: -1 | 1) =>
    setMeals((ms) => {
      const j = i + d;
      if (j < 0 || j >= ms.length) return ms;
      const next = [...ms];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  function pickName(i: number, r: number, name: string) {
    const hit = findFood(foods, name);
    setFood(i, r, hit ? { name: hit.name, kcal100: hit.kcal100, p100: hit.p100, c100: hit.c100, f100: hit.f100 } : { name });
  }

  return (
    <div className="mp-builder">
      <datalist id={listId}>{foods.map((x) => <option key={x.name} value={x.name} />)}</datalist>
      {meals.map((m, i) => {
        const mt = mealTotals(m);
        return (
          <fieldset key={i} className="mp-meal">
            <div className="mp-meal-head">
              <TextInput label="Meal" value={m.name} onChange={(e) => setMeal(i, { name: e.target.value })} />
              <TextInput label="Time" value={m.time ?? ""} onChange={(e) => setMeal(i, { time: e.target.value })} placeholder="7am" />
              <div className="mp-meal-tools">
                <button type="button" className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${m.name || "meal"} up`}>↑</button>
                <button type="button" className="icon-btn" onClick={() => move(i, 1)} disabled={i === meals.length - 1} aria-label={`Move ${m.name || "meal"} down`}>↓</button>
                <Button size="sm" variant="ghost" onClick={() => setMeals((ms) => [...ms.slice(0, i + 1), { ...m, name: `${m.name} (copy)`, foods: (m.foods ?? []).map((x) => ({ ...x })) }, ...ms.slice(i + 1)])}>Duplicate</Button>
                <Button size="sm" variant="ghost" onClick={() => setMeals((ms) => ms.filter((_, j) => j !== i))}>Remove</Button>
              </div>
            </div>
            <table className="mp-table">
              <thead>
                <tr><th>Food</th><th className="num">Grams</th><th className="num">kcal</th><th className="num">P</th><th className="num">C</th><th className="num">F</th><th><span className="sr-only">Remove</span></th></tr>
              </thead>
              <tbody>
                {(m.foods ?? []).map((x, r) => {
                  const t = foodTotals(x);
                  const known = !!findFood(foods, x.name);
                  return (
                    <tr key={r}>
                      <td>
                        <input aria-label="Food" list={listId} value={x.name} placeholder="Start typing a food…" onChange={(e) => pickName(i, r, e.target.value)} />
                        {x.name.trim() && !known && x.kcal100 === 0 && (
                          <button type="button" className="link-btn small" onClick={() => setNewFood({ meal: i, row: r, name: x.name })}>Not in your list: add “{x.name}”</button>
                        )}
                      </td>
                      <td className="num"><input aria-label="Grams" type="number" min={0} step={5} value={x.grams || ""} onChange={(e) => setFood(i, r, { grams: Number(e.target.value) || 0 })} /></td>
                      <td className="num">{r0(t.kcal)}</td>
                      <td className="num">{r1(t.p)}</td>
                      <td className="num">{r1(t.c)}</td>
                      <td className="num">{r1(t.f)}</td>
                      <td><button type="button" className="icon-btn" aria-label={`Remove ${x.name || "food"}`} onClick={() => setMeal(i, { foods: (m.foods ?? []).filter((_, k) => k !== r) })}>×</button></td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td>
                    <Button size="sm" variant="secondary" onClick={() => setMeal(i, { foods: [...(m.foods ?? []), { name: "", grams: 100, kcal100: 0, p100: 0, c100: 0, f100: 0 }] })}>Add food</Button>
                  </td>
                  <th className="num" scope="row">Meal</th>
                  <td className="num">{r0(mt.kcal)}</td>
                  <td className="num">{r0(mt.p)}</td>
                  <td className="num">{r0(mt.c)}</td>
                  <td className="num">{r0(mt.f)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
            <TextInput label="Notes for this meal (optional)" value={m.description ?? ""} onChange={(e) => setMeal(i, { description: e.target.value })} placeholder="Swap rice for 250 g potato if you like" />
          </fieldset>
        );
      })}
      <div className="mp-foot">
        <Button size="sm" variant="secondary" onClick={() => setMeals((ms) => [...ms, { name: `Meal ${ms.length + 1}`, time: "", description: "", foods: [] }])}>Add meal</Button>
        <Button size="sm" variant="ghost" onClick={() => setNewFood({ meal: -1, row: -1, name: "" })}>Add a food to your list</Button>
      </div>
      <dl className="stats mp-day">
        <div className="stat"><dt>{dayLabel ?? "Day"} total</dt><dd>{r0(totals.kcal)}<small>kcal</small></dd></div>
        <div className="stat"><dt>Protein</dt><dd>{r0(totals.p)}<small>g</small></dd></div>
        <div className="stat"><dt>Carbs</dt><dd>{r0(totals.c)}<small>g</small></dd></div>
        <div className="stat"><dt>Fat</dt><dd>{r0(totals.f)}<small>g</small></dd></div>
      </dl>
      <p className="muted small">Food values are standard per-100 g references. Add your own foods from a nutrition label to use exact numbers.</p>
      <NewFoodModal
        open={newFood !== null}
        initialName={newFood?.name ?? ""}
        onClose={() => setNewFood(null)}
        onSaved={(food) => {
          if (newFood && newFood.meal >= 0) setFood(newFood.meal, newFood.row, { name: food.name, kcal100: food.kcal100, p100: food.p100, c100: food.c100, f100: food.f100 });
          setNewFood(null);
        }}
      />
    </div>
  );
}

/** Save a food from a nutrition label. Values are entered per serving and stored per 100 g. */
function NewFoodModal({ open, initialName, onClose, onSaved }: { open: boolean; initialName: string; onClose: () => void; onSaved: (food: FoodRef) => void }) {
  const { uid } = useSignedIn();
  const [run, busy] = useAction();
  const [name, setName] = useState("");
  const [serving, setServing] = useState("100");
  const [kcal, setKcal] = useState("");
  const [p, setP] = useState("");
  const [c, setC] = useState("");
  const [fat, setFat] = useState("");
  useEffect(() => {
    if (!open) return;
    setName(initialName);
    setServing("100");
    setKcal("");
    setP("");
    setC("");
    setFat("");
  }, [open, initialName]);

  const g = num(serving);
  const per100 = (v: string) => (g ? r1(((num(v) ?? 0) * 100) / g) : 0);
  const valid = name.trim() && g && g > 0 && num(kcal) != null;

  async function save() {
    if (!valid) return;
    const food = { name: name.trim(), kcal100: per100(kcal), p100: per100(p), c100: per100(c), f100: per100(fat) };
    const ok = await run(async () => {
      await addDoc(collection(db, "foods"), { ...food, createdBy: uid, updatedAt: serverTimestamp() });
      return true;
    }, `${food.name} added to your foods`);
    if (ok) onSaved(food);
  }

  return (
    <Modal open={open} onClose={onClose} title="Add a food" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button busy={busy} disabled={!valid} onClick={save}>Save food</Button></>}>
      <div className="stack">
        <TextInput label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Dave's Killer Bread, thin-sliced" />
        <p className="muted small">Copy the numbers from the nutrition label. They're converted to per 100 g for you.</p>
        <div className="form-grid form-grid-5">
          <TextInput label="Serving (g)" type="number" min={1} value={serving} onChange={(e) => setServing(e.target.value)} />
          <TextInput label="Calories" type="number" min={0} value={kcal} onChange={(e) => setKcal(e.target.value)} />
          <TextInput label="Protein (g)" type="number" min={0} step="0.1" value={p} onChange={(e) => setP(e.target.value)} />
          <TextInput label="Carbs (g)" type="number" min={0} step="0.1" value={c} onChange={(e) => setC(e.target.value)} />
          <TextInput label="Fat (g)" type="number" min={0} step="0.1" value={fat} onChange={(e) => setFat(e.target.value)} />
        </div>
        {valid && g !== 100 && <p className="small">Per 100 g: {per100(kcal)} kcal · P {per100(p)} · C {per100(c)} · F {per100(fat)}</p>}
      </div>
    </Modal>
  );
}
