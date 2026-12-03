import { addDays, fromYmd, type Ymd } from "./dates";

export type Effort = "grab" | "quick" | "crockpot" | "cook";
export const EFFORTS: Effort[] = ["grab", "quick", "crockpot", "cook"];
export const EFFORT_LABEL: Record<Effort, string> = {
  grab: "Grab & go",
  quick: "Quick",
  crockpot: "Crockpot",
  cook: "Real cook",
};
export const EFFORT_HINT: Record<Effort, string> = {
  grab: "Buy it, heat it, done",
  quick: "About 20 minutes",
  crockpot: "Start it in the morning",
  cook: "When you've got the energy",
};

export type Meal = {
  id: string;
  name: string;
  effort: Effort;
  ingredients: string[];
  steps: string | null;
  thaw: string | null;
  notes: string | null;
};
export const MEAL_COLUMNS = "id, name, effort, ingredients, steps, thaw, notes";

export type Mood = "busy" | "energy";
export type Dinner = {
  id: string;
  date: Ymd;
  recipe_id: string | null;
  free_text: string | null;
  cook_id: string | null;
  mood: Mood | null;
};
export const DINNER_COLUMNS = "id, date, recipe_id, free_text, cook_id, mood";

/** 1 = eats it, 0 = her own version (see note), -1 = won't eat it. */
export type Vote = { recipe_id: string; member_id: string; vote: 1 | 0 | -1; note?: string | null };

// ——— Stores and sections ———

export const STORES = [
  { id: "tj", name: "Trader Joe's" },
  { id: "aldi", name: "Aldi" },
  { id: "walmart", name: "Walmart" },
  { id: "costco", name: "Costco" },
  { id: "sams", name: "Sam's Club" },
] as const;
export type StoreId = (typeof STORES)[number]["id"];
export const FIRST_STORE: StoreId = "tj";
export const storeName = (id: string | null | undefined) => STORES.find((s) => s.id === id)?.name ?? "Any store";
/** Where a "not here" item goes next: TJ's, then Aldi, then Walmart. Bulk stores hand off to Walmart. */
export function nextStore(id: string | null | undefined): StoreId {
  if (!id || id === "tj") return "aldi";
  if (id === "aldi") return "walmart";
  if (id === "walmart") return "tj";
  return "walmart";
}

export const SECTIONS = ["Produce", "Meat & fish", "Dairy & eggs", "Bakery", "Deli", "Frozen", "Pantry", "Snacks", "Drinks", "Household", "Other"] as const;
export type Section = (typeof SECTIONS)[number];

const SECTION_WORDS: [Section, RegExp][] = [
  ["Frozen", /\b(frozen|ice cream|pizza|nuggets|tater|fries|waffles|popsicle|pierogi|dumplings|potstickers)\b/i],
  ["Meat & fish", /\b(chicken|beef|pork|turkey|sausage|bacon|steak|ham|salmon|fish|shrimp|meatballs|brisket|roast|chops|ground)\b/i],
  ["Dairy & eggs", /\b(milk|cheese|yogurt|butter|eggs?|cream|sour cream|cottage|creamer)\b/i],
  ["Produce", /\b(apples?|bananas?|berries|strawberr\w*|grapes|lettuce|salad|spinach|tomato\w*|onions?|garlic|peppers?|potato\w*|carrots?|broccoli|cucumbers?|avocados?|lemons?|limes?|celery|corn|fruit|veg\w*|herbs?|cilantro|zucchini|mushrooms?)\b/i],
  ["Bakery", /\b(bread|buns|rolls|bagels|tortillas?|croissants?|muffins?|pita|naan)\b/i],
  ["Deli", /\b(rotisserie|deli|hummus|lunch meat|salami|turkey slices)\b/i],
  ["Snacks", /\b(chips|crackers|goldfish|pretzels|cookies|granola|bars?|popcorn|nuts|trail mix|candy)\b/i],
  ["Drinks", /\b(coffee|tea|juice|soda|water|seltzer|la croix|wine|beer|kombucha)\b/i],
  ["Household", /\b(paper towels?|toilet paper|soap|detergent|trash bags?|foil|wrap|sponges?|wipes|tissues|shampoo|toothpaste|diapers)\b/i],
  ["Pantry", /\b(pasta|rice|beans|sauce|soup|broth|stock|flour|sugar|oil|vinegar|spices?|salt|pepper|cereal|oats|peanut butter|jelly|honey|syrup|salsa|seasoning|taco|mac|noodles|canned|ketchup|mustard|mayo|dressing)\b/i],
];
export function guessSection(name: string): Section {
  for (const [s, re] of SECTION_WORDS) if (re.test(name)) return s;
  return "Other";
}
export const sectionOf = (i: { name: string; section?: string | null }): Section =>
  (SECTIONS as readonly string[]).includes(i.section ?? "") ? (i.section as Section) : guessSection(i.name);

// ——— Planning ———

export const isWeekend = (d: Ymd) => {
  const w = fromYmd(d).getDay();
  return w === 0 || w === 6;
};

/** Which efforts fit a night. Weeknights are always low-energy unless someone says otherwise. */
export function effortsFor(d: Ymd, mood: Mood | null, busy: boolean, light: boolean): Effort[] {
  if (mood === "busy" || busy) return ["crockpot", "grab"];
  if (mood === "energy") return light ? ["quick", "crockpot"] : ["cook", "quick", "crockpot"];
  if (isWeekend(d) && !light) return ["cook", "quick", "crockpot", "grab"];
  return ["quick", "crockpot", "grab"];
}

/**
 * Fill the open nights of a week from the meal bank. Busy nights get crockpot
 * or grab & go, weekends can be a real cook, nothing repeats within the week,
 * and meals a kid voted down are left out.
 */
export function planWeek({
  days,
  dinners,
  meals,
  votes,
  kids,
  busyDays,
  light,
  recent,
  seed = Date.now(),
}: {
  days: Ymd[];
  dinners: Dinner[];
  meals: Meal[];
  votes: Vote[];
  kids: string[];
  busyDays: Set<Ymd>;
  light: boolean;
  recent: string[];
  seed?: number;
}): { date: Ymd; recipeId: string }[] {
  let r = seed % 2147483647 || 1;
  const rand = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const kidVotes = (id: string) => votes.filter((v) => v.recipe_id === id && kids.includes(v.member_id));
  // Any kid's "won't eat it" keeps a meal out; "her own version" counts as a mild yes.
  const vetoed = (id: string) => kidVotes(id).some((v) => v.vote === -1);
  const kidScore = (id: string) => kidVotes(id).reduce((n, v) => n + (v.vote === 1 ? 1 : 0.3), 0);
  const used = new Set(dinners.filter((d) => days.includes(d.date) && d.recipe_id).map((d) => d.recipe_id!));
  const out: { date: Ymd; recipeId: string }[] = [];
  for (const d of days) {
    const existing = dinners.find((x) => x.date === d);
    if (existing && (existing.recipe_id || existing.free_text)) continue;
    const efforts = effortsFor(d, existing?.mood ?? null, busyDays.has(d), light);
    const pick = meals
      .filter((m) => efforts.includes(m.effort) && !used.has(m.id) && !vetoed(m.id))
      .map((m) => ({
        m,
        score: (efforts.length - efforts.indexOf(m.effort)) * 0.6 + kidScore(m.id) * 1.5 - (recent.includes(m.id) ? 2 : 0) + rand() * 2.5,
      }))
      .sort((a, b) => b.score - a.score)[0]?.m;
    if (!pick) continue;
    used.add(pick.id);
    out.push({ date: d, recipeId: pick.id });
  }
  return out;
}

/** Thaw and crockpot reminders for a planned dinner, in the device's local time. */
export function remindersFor(meal: Meal, date: Ymd, cookName: string | null): { title: string; at: string }[] {
  const at = (day: Ymd, h: number, m = 0) => {
    const t = fromYmd(day);
    t.setHours(h, m, 0, 0);
    return t.toISOString();
  };
  const who = cookName ? ` (${cookName} is cooking)` : "";
  const out: { title: string; at: string }[] = [];
  if (meal.thaw) out.push({ title: `Thaw the ${meal.thaw} for tomorrow's ${meal.name}${who}`, at: at(addDays(date, -1), 19) });
  if (meal.effort === "crockpot") out.push({ title: `Start the crockpot: ${meal.name}${who}`, at: at(date, 7, 30) });
  return out;
}

/** Easy family staples to start from. Short lists on purpose. */
export const STARTER_MEALS: Omit<Meal, "id">[] = [
  { name: "Rotisserie chicken night", effort: "grab", ingredients: ["Rotisserie chicken", "Bagged salad", "Dinner rolls"], steps: "Warm the rolls. Pull the chicken. Done.", thaw: null, notes: null },
  { name: "Frozen pizza", effort: "grab", ingredients: ["Frozen pizza", "Baby carrots"], steps: "Oven per the box.", thaw: null, notes: null },
  { name: "Pigs in a blanket", effort: "grab", ingredients: ["Cocktail franks", "Crescent rolls", "Apples"], steps: "Wrap, bake 12–15 min at 375°F.", thaw: null, notes: null },
  { name: "Breakfast for dinner", effort: "quick", ingredients: ["Eggs", "Frozen waffles", "Bacon", "Berries"], steps: "Scramble eggs, toast waffles, bacon in the oven or air fryer.", thaw: null, notes: null },
  { name: "Quesadillas", effort: "quick", ingredients: ["Tortillas", "Shredded cheese", "Rotisserie chicken", "Salsa"], steps: "Fill, fold, pan or griddle 3 min a side.", thaw: null, notes: null },
  { name: "Tacos", effort: "quick", ingredients: ["Ground beef", "Taco seasoning", "Taco shells", "Shredded cheese", "Lettuce"], steps: "Brown the beef, add seasoning and water, set out toppings.", thaw: "ground beef", notes: null },
  { name: "Spaghetti and meat sauce", effort: "quick", ingredients: ["Spaghetti", "Jarred marinara", "Ground beef", "Bagged salad"], steps: "Boil pasta. Brown beef, add sauce, simmer.", thaw: "ground beef", notes: null },
  { name: "Mac and cheese + nuggets", effort: "grab", ingredients: ["Boxed mac and cheese", "Frozen chicken nuggets", "Frozen peas"], steps: "Nuggets in the air fryer while the mac cooks.", thaw: null, notes: null },
  { name: "Grilled cheese and tomato soup", effort: "quick", ingredients: ["Bread", "Sliced cheese", "Butter", "Tomato soup"], steps: "Heat the soup, griddle the sandwiches.", thaw: null, notes: null },
  { name: "Sheet-pan sausage and veggies", effort: "quick", ingredients: ["Smoked sausage", "Baby potatoes", "Frozen green beans"], steps: "Everything on one pan, 425°F for 25 min.", thaw: null, notes: null },
  { name: "Trader Joe's orange chicken", effort: "grab", ingredients: ["Frozen orange chicken", "Frozen rice", "Frozen broccoli"], steps: "Everything per the bags.", thaw: null, notes: null },
  { name: "Hot dogs and chips", effort: "grab", ingredients: ["Hot dogs", "Hot dog buns", "Chips", "Fruit"], steps: null, thaw: null, notes: null },
  { name: "Crockpot salsa chicken", effort: "crockpot", ingredients: ["Chicken breasts", "Jar of salsa", "Taco seasoning", "Tortillas", "Shredded cheese"], steps: "Chicken, salsa and seasoning in the pot. Low 6–8 h. Shred and serve in tortillas.", thaw: "chicken", notes: null },
  { name: "Crockpot pulled pork", effort: "crockpot", ingredients: ["Pork shoulder", "BBQ sauce", "Hamburger buns", "Coleslaw mix"], steps: "Pork and half the sauce, low 8 h. Shred, add the rest of the sauce.", thaw: "pork shoulder", notes: null },
  { name: "Crockpot chili", effort: "crockpot", ingredients: ["Ground beef", "Canned beans", "Canned diced tomatoes", "Chili seasoning", "Shredded cheese"], steps: "Brown the beef first if you can. Everything in, low 6–8 h.", thaw: "ground beef", notes: null },
  { name: "Crockpot pot roast", effort: "crockpot", ingredients: ["Chuck roast", "Baby carrots", "Baby potatoes", "Onion soup mix"], steps: "Veggies on the bottom, roast on top, soup mix and a cup of water. Low 8 h.", thaw: "chuck roast", notes: null },
  { name: "Crockpot Italian chicken", effort: "crockpot", ingredients: ["Chicken breasts", "Italian dressing", "Cream cheese", "Pasta"], steps: "Chicken and dressing, low 6 h. Stir in cream cheese, serve over pasta.", thaw: "chicken", notes: null },
  { name: "Burgers", effort: "cook", ingredients: ["Ground beef", "Hamburger buns", "Sliced cheese", "Frozen fries"], steps: "Form patties, grill or pan. Fries in the air fryer.", thaw: "ground beef", notes: null },
  { name: "Baked chicken and rice", effort: "cook", ingredients: ["Chicken thighs", "Rice", "Frozen broccoli", "Seasoning"], steps: "Season thighs, 425°F for 35 min. Rice and broccoli on the side.", thaw: "chicken", notes: null },
  { name: "Leftovers night", effort: "grab", ingredients: [], steps: "Clean out the fridge.", thaw: null, notes: null },
];
