import type { DayType, Macros, Meal, NutritionPlan, PlanFood } from "../types";

/** Per-100 g values. Standard reference values (USDA-style), rounded. */
export interface FoodRef {
  name: string;
  kcal100: number;
  p100: number;
  c100: number;
  f100: number;
  /** Set for the coach's own saved foods. */
  id?: string;
}

const f = (name: string, kcal100: number, p100: number, c100: number, f100: number): FoodRef => ({ name, kcal100, p100, c100, f100 });

export const BUILT_IN_FOODS: FoodRef[] = [
  // proteins
  f("Chicken breast, cooked", 165, 31, 0, 3.6),
  f("Chicken breast, raw", 120, 22.5, 0, 2.6),
  f("Chicken thigh, skinless, cooked", 179, 24.8, 0, 8.2),
  f("Turkey breast, roasted", 147, 30, 0, 2.1),
  f("Ground turkey 93/7, raw", 150, 18.7, 0, 8.3),
  f("Ground beef 93/7, raw", 152, 20.9, 0, 7),
  f("Ground beef 90/10, raw", 176, 20, 0, 10),
  f("Sirloin steak, lean, cooked", 183, 30, 0, 6.3),
  f("Pork tenderloin, cooked", 143, 26.2, 0, 3.5),
  f("Salmon, raw", 208, 20.4, 0, 13.4),
  f("Salmon, cooked", 206, 22.1, 0, 12.4),
  f("Tilapia, raw", 96, 20.1, 0, 1.7),
  f("Cod, raw", 82, 17.8, 0, 0.7),
  f("Shrimp, cooked", 99, 24, 0.2, 0.3),
  f("Tuna, canned in water, drained", 116, 25.5, 0, 0.8),
  f("Egg, whole (about 50 g each)", 143, 12.6, 0.7, 9.5),
  f("Egg whites", 52, 10.9, 0.7, 0.2),
  f("Tofu, firm", 144, 17.3, 2.8, 8.7),
  f("Whey protein powder (typical)", 400, 80, 8, 6),
  f("Bacon, cooked", 541, 37, 1.4, 42),
  // dairy
  f("Greek yogurt, nonfat, plain", 59, 10.2, 3.6, 0.4),
  f("Cottage cheese, 2%", 84, 11, 4.3, 2.3),
  f("Milk, 2%", 50, 3.3, 4.8, 2),
  f("Milk, skim", 34, 3.4, 5, 0.1),
  f("Cheddar cheese", 403, 24.9, 1.3, 33.1),
  f("Mozzarella, part-skim", 254, 24.3, 2.8, 15.9),
  f("Feta cheese", 264, 14.2, 4.1, 21.3),
  // carbs
  f("Oats, rolled, dry", 379, 13.2, 67.7, 6.5),
  f("White rice, cooked", 130, 2.7, 28.2, 0.3),
  f("White rice, dry", 365, 7.1, 80, 0.7),
  f("Brown rice, cooked", 123, 2.7, 25.6, 1),
  f("Pasta, cooked", 158, 5.8, 30.9, 0.9),
  f("Pasta, dry", 371, 13, 74.7, 1.5),
  f("Quinoa, cooked", 120, 4.4, 21.3, 1.9),
  f("Potato, baked with skin", 93, 2.5, 21.2, 0.1),
  f("Sweet potato, baked", 90, 2, 20.7, 0.2),
  f("Bread, whole wheat", 252, 12.4, 42.7, 3.5),
  f("Bagel, plain", 250, 10, 49, 1.5),
  f("Tortilla, flour", 304, 8, 50, 7.5),
  f("Tortilla, corn", 218, 5.7, 44.6, 2.9),
  f("Rice cakes", 387, 8.2, 81.5, 2.8),
  f("Black beans, cooked", 132, 8.9, 23.7, 0.5),
  f("Lentils, cooked", 116, 9, 20.1, 0.4),
  // fruit
  f("Banana", 89, 1.1, 22.8, 0.3),
  f("Apple", 52, 0.3, 13.8, 0.2),
  f("Blueberries", 57, 0.7, 14.5, 0.3),
  f("Strawberries", 32, 0.7, 7.7, 0.3),
  f("Orange", 47, 0.9, 11.8, 0.1),
  f("Grapes", 69, 0.7, 18.1, 0.2),
  f("Pineapple", 50, 0.5, 13.1, 0.1),
  // vegetables
  f("Broccoli", 34, 2.8, 6.6, 0.4),
  f("Spinach", 23, 2.9, 3.6, 0.4),
  f("Green beans", 31, 1.8, 7, 0.2),
  f("Asparagus", 20, 2.2, 3.9, 0.1),
  f("Mixed salad greens", 17, 1.5, 3, 0.2),
  f("Bell pepper", 31, 1, 6, 0.3),
  f("Carrots", 41, 0.9, 9.6, 0.2),
  f("Zucchini", 17, 1.2, 3.1, 0.3),
  f("Cauliflower", 25, 1.9, 5, 0.3),
  f("Mixed vegetables, frozen", 64, 2.9, 13, 0.5),
  // fats & extras
  f("Avocado", 160, 2, 8.5, 14.7),
  f("Olive oil", 884, 0, 0, 100),
  f("Butter", 717, 0.9, 0.1, 81),
  f("Peanut butter", 588, 25, 20, 50),
  f("Almonds", 579, 21.2, 21.6, 49.9),
  f("Walnuts", 654, 15.2, 13.7, 65.2),
  f("Chia seeds", 486, 16.5, 42.1, 30.7),
  f("Hummus", 166, 7.9, 14.3, 9.6),
  f("Honey", 304, 0.3, 82.4, 0),
  f("Dark chocolate, 70%", 598, 7.8, 45.9, 42.6),
];

export interface Totals {
  kcal: number;
  p: number;
  c: number;
  f: number;
}
export const ZERO: Totals = { kcal: 0, p: 0, c: 0, f: 0 };

export function foodTotals(food: PlanFood): Totals {
  const k = (food.grams || 0) / 100;
  return { kcal: food.kcal100 * k, p: food.p100 * k, c: food.c100 * k, f: food.f100 * k };
}
export const add = (a: Totals, b: Totals): Totals => ({ kcal: a.kcal + b.kcal, p: a.p + b.p, c: a.c + b.c, f: a.f + b.f });
export const mealTotals = (meal: Meal): Totals => (meal.foods ?? []).map(foodTotals).reduce(add, ZERO);
export const planTotals = (meals: Meal[]): Totals => meals.map(mealTotals).reduce(add, ZERO);

/** Calories implied by macro grams (4 / 4 / 9). */
export function kcalFromMacros(p?: number | null, c?: number | null, fat?: number | null): number | null {
  if (p == null && c == null && fat == null) return null;
  return Math.round((p ?? 0) * 4 + (c ?? 0) * 4 + (fat ?? 0) * 9);
}

export const r0 = (n: number) => Math.round(n);
export const r1 = (n: number) => Math.round(n * 10) / 10;

export function findFood(list: FoodRef[], name: string): FoodRef | undefined {
  const key = name.trim().toLowerCase();
  if (!key) return undefined;
  return list.find((x) => x.name.toLowerCase() === key);
}

/** The targets and meals for one day type. Plans without a split use the same day for both. */
export function dayOf(plan: NutritionPlan, day: DayType): { dailyCalories?: number | null; macros?: Macros; meals: Meal[] } {
  if (day === "rest" && plan.split && plan.restDay) {
    return { dailyCalories: plan.restDay.dailyCalories, macros: { ...plan.restDay.macros, fiberG: plan.macros?.fiberG }, meals: plan.restDay.meals ?? [] };
  }
  return { dailyCalories: plan.dailyCalories, macros: plan.macros, meals: plan.meals ?? [] };
}
