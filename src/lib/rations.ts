import type { Ymd } from "./dates";

export type FoodKind = "breakfast" | "snack" | "lunch" | "drink";
export type BentoSlot = "protein" | "fiber" | "crunch" | "fat" | "treat";
export type Slot = "breakfast" | "morning" | "lunch" | "afternoon" | "dinner" | "drink" | "water" | "bento";

export type Food = {
  id: string;
  name: string;
  kind: FoodKind;
  bento: BentoSlot | null;
  protein: number;
  fiber: number;
  serving: string | null;
  favorite: boolean;
};
export const FOOD_COLUMNS = "id, name, kind, bento, protein, fiber, serving, favorite";

export type Entry = {
  id: string;
  date: Ymd;
  slot: Slot;
  name: string;
  food_id: string | null;
  protein: number;
  fiber: number;
  logged: boolean;
  logged_at: string | null;
};
export const ENTRY_COLUMNS = "id, date, slot, name, food_id, protein, fiber, logged, logged_at";

export type Goals = { protein_goal: number; fiber_goal: number; water_goal: number; bento_days: boolean };
export const DEFAULT_GOALS: Goals = { protein_goal: 95, fiber_goal: 25, water_goal: 8, bento_days: false };

export const KIND_LABEL: Record<FoodKind, string> = {
  breakfast: "Breakfast",
  snack: "Snack",
  lunch: "Lunch",
  drink: "Drink",
};

export const BENTO_SLOTS: BentoSlot[] = ["protein", "fiber", "crunch", "fat", "treat"];
export const BENTO_LABEL: Record<BentoSlot, string> = {
  protein: "Protein",
  fiber: "Fruit & veg",
  crunch: "Crunch",
  fat: "Healthy fat",
  treat: "Little treat",
};

/** The day, in the order it's eaten. `kinds` decides what the picker offers. */
export const DAY_SLOTS: { slot: Slot; label: string; when: string; kinds: FoodKind[] }[] = [
  { slot: "breakfast", label: "Breakfast", when: "around 9", kinds: ["breakfast", "snack"] },
  { slot: "morning", label: "Morning snack", when: "between", kinds: ["snack"] },
  { slot: "lunch", label: "Lunch", when: "around noon", kinds: ["lunch", "snack"] },
  { slot: "afternoon", label: "Afternoon snacks", when: "before dinner", kinds: ["snack"] },
  { slot: "dinner", label: "Dinner", when: "5 or 6", kinds: ["lunch"] },
];

export const num = (n: unknown) => {
  const v = Number(n);
  return Number.isFinite(v) ? Math.round(v * 10) / 10 : 0;
};
export const grams = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)}g`;

export function totals(entries: Entry[]) {
  let protein = 0;
  let fiber = 0;
  let water = 0;
  for (const e of entries) {
    if (!e.logged) continue;
    if (e.slot === "water") water++;
    protein += Number(e.protein) || 0;
    fiber += Number(e.fiber) || 0;
  }
  return { protein: num(protein), fiber: num(fiber), water };
}

/**
 * What to reach for next: the best fit for what's left today, leaning protein
 * until that's nearly met, then fiber. Skips things already eaten today.
 */
export function suggestions(foods: Food[], eatenToday: Entry[], goals: Goals, count = 3): Food[] {
  const t = totals(eatenToday);
  const needP = Math.max(0, goals.protein_goal - t.protein);
  const needF = Math.max(0, goals.fiber_goal - t.fiber);
  if (needP <= 0 && needF <= 0) return [];
  const eaten = new Set(eatenToday.map((e) => e.food_id));
  const wP = needP > 10 ? 1 : 0.3;
  const wF = needF > 0 ? (needP > 10 ? 1.5 : 3) : 0;
  return foods
    .filter((f) => f.kind === "snack" && !eaten.has(f.id))
    .map((f) => ({ f, score: wP * Math.min(f.protein, needP) + wF * Math.min(f.fiber, needF) + (f.favorite ? 2 : 0) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .map((x) => x.f);
}

type Starter = Omit<Food, "id" | "favorite">;
const s = (name: string, kind: FoodKind, protein: number, fiber: number, serving: string, bento: BentoSlot | null = null): Starter => ({
  name,
  kind,
  protein,
  fiber,
  serving,
  bento,
});

/**
 * Grab-and-go first. Typical label numbers: edit any of them to match what you
 * actually buy. No mushrooms, no cottage cheese, no protein shakes.
 */
export const STARTER_FOODS: Starter[] = [
  // Drinks: counted, not the plan.
  s("Fairlife milk", "drink", 13, 0, "1 cup"),
  s("Protein coffee", "drink", 15, 0, "1 bottle (check label)"),
  s("Clear protein water", "drink", 20, 0, "1 scoop (check label)"),
  s("Almond milk", "drink", 1, 0, "1 cup"),

  // Breakfast: hot oatmeal, no cooking a full breakfast.
  s("Hearty oatmeal with Fairlife", "breakfast", 18, 4, "½ cup old-fashioned oats + 1 cup Fairlife"),
  s("Oatmeal + peanut butter", "breakfast", 25, 6, "oats in Fairlife + 2 tbsp PB"),
  s("Oatmeal + chia & berries", "breakfast", 20, 10, "oats in Fairlife + 1 tbsp chia + berries"),
  s("Batch steel-cut oats, reheated", "breakfast", 18, 5, "¼ cup dry steel-cut + 1 cup Fairlife"),
  s("Oatmeal with egg whites whisked in", "breakfast", 24, 4, "oats in Fairlife + ½ cup egg whites"),
  s("Greek yogurt bowl", "breakfast", 22, 6, "1 cup plain Greek + berries + granola"),
  s("Frozen egg bites", "breakfast", 17, 0, "2 bites"),
  s("Peanut butter toast + banana", "breakfast", 12, 7, "whole-grain toast, 2 tbsp PB"),
  s("Turkey & cheese English muffin", "breakfast", 20, 3, "whole-grain muffin"),

  // Lunch: assemble, don't cook.
  s("Turkey sandwich on whole grain", "lunch", 25, 5, "3 oz turkey, cheese"),
  s("Rotisserie chicken + bagged salad", "lunch", 28, 4, "3 oz chicken"),
  s("Chicken salad wrap", "lunch", 22, 5, "high-fiber wrap"),
  s("Tuna salad + crackers", "lunch", 20, 3, "1 packet"),
  s("Lentil soup", "lunch", 12, 9, "1 cup"),
  s("Dinner leftovers", "lunch", 20, 4, "about a plate (adjust)"),

  // Snacks, sorted into bento slots.
  s("String cheese", "snack", 7, 0, "1 stick", "protein"),
  s("Turkey roll-ups", "snack", 14, 0, "3 slices + cheese", "protein"),
  s("Hard-boiled eggs", "snack", 12, 0, "2 eggs (store-bought peeled)", "protein"),
  s("Meat stick", "snack", 7, 0, "1 stick", "protein"),
  s("Tuna packet", "snack", 17, 0, "1 packet", "protein"),
  s("Chicken packet", "snack", 13, 0, "1 packet", "protein"),
  s("Greek yogurt cup", "snack", 15, 0, "1 single cup", "protein"),
  s("Edamame", "snack", 9, 4, "½ cup shelled", "protein"),
  s("Babybel", "snack", 5, 0, "1 round", "protein"),
  s("Raspberries", "snack", 1.5, 8, "1 cup", "fiber"),
  s("Pear", "snack", 0.5, 6, "1 medium", "fiber"),
  s("Apple", "snack", 0.5, 4, "1 medium", "fiber"),
  s("Kiwi", "snack", 2, 4, "2 kiwis", "fiber"),
  s("Baby carrots", "snack", 1, 3, "1 cup", "fiber"),
  s("Snap peas", "snack", 2, 2, "1 cup", "fiber"),
  s("Prunes", "snack", 1, 3, "4 prunes", "fiber"),
  s("Clementines", "snack", 1, 2, "2 small", "fiber"),
  s("Roasted chickpeas", "snack", 6, 5, "⅓ cup", "crunch"),
  s("Pistachios", "snack", 6, 3, "1 oz (about 49)", "crunch"),
  s("Almonds", "snack", 6, 3.5, "1 oz (about 23)", "crunch"),
  s("Popcorn", "snack", 3, 3.5, "3 cups popped", "crunch"),
  s("Whole-grain crackers", "snack", 3, 3, "1 serving", "crunch"),
  s("Peanut butter", "snack", 7, 2, "2 tbsp", "fat"),
  s("Hummus", "snack", 4, 3, "¼ cup", "fat"),
  s("Avocado", "snack", 2, 5, "½ avocado", "fat"),
  s("Guacamole cup", "snack", 1, 3, "1 mini cup", "fat"),
  s("Cheese cubes", "snack", 7, 0, "1 oz", "fat"),
  s("Dark chocolate", "snack", 1, 2, "1–2 squares", "treat"),
  s("Protein bar", "snack", 20, 8, "1 bar (check label)", "treat"),
  s("Trail mix", "snack", 4, 2, "¼ cup", "treat"),
  s("Chia pudding cup", "snack", 5, 8, "1 cup", "treat"),
];
