"use server";

import { revalidatePath } from "next/cache";
import { requireActor, requireSession } from "@/lib/session";
import { supabaseAs } from "@/lib/supabase";
import {
  DINNER_COLUMNS,
  EFFORTS,
  MEAL_COLUMNS,
  STARTER_MEALS,
  STORES,
  SECTIONS,
  type Dinner,
  type Effort,
  type Meal,
  type Mood,
  type Vote,
} from "@/lib/galley";

const SAVE_ERROR = "Couldn't save. Check your connection and try again.";
const NOT_ADULT = "Only grown-ups can change the dinner plan.";
const isYmd = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const refresh = () => {
  revalidatePath("/galley");
  revalidatePath("/log");
  revalidatePath("/plan");
  revalidatePath("/bridge");
};

export type GalleyData = {
  ok: boolean;
  meals: Meal[];
  dinners: Dinner[];
  votes: Vote[];
  /** Calendar events, so the browser can spot activity nights in its own time zone. */
  events: { starts_at: string; all_day: boolean }[];
};

export async function loadGalley(from: string, to: string): Promise<GalleyData> {
  const empty: GalleyData = { ok: false, meals: [], dinners: [], votes: [], events: [] };
  if (!isYmd(from) || !isYmd(to)) return empty;
  try {
    const a = await requireActor();
    const db = supabaseAs(a.token);
    const lo = new Date(Date.parse(from) - 86400000).toISOString();
    const hi = new Date(Date.parse(to) + 2 * 86400000).toISOString();
    const [meals, dinners, votes, events] = await Promise.all([
      db.from("recipes").select(MEAL_COLUMNS).order("name"),
      db.from("dinner_plan").select(DINNER_COLUMNS).gte("date", from).lte("date", to),
      db.from("meal_votes").select("recipe_id, member_id, vote, note"),
      db.from("calendar_cache").select("starts_at, all_day").gte("starts_at", lo).lt("starts_at", hi),
    ]);
    return {
      ok: !meals.error && !dinners.error && !votes.error,
      meals: (meals.data ?? []) as Meal[],
      dinners: (dinners.data ?? []) as Dinner[],
      votes: (votes.data ?? []) as Vote[],
      events: events.data ?? [],
    };
  } catch {
    return empty;
  }
}

export type MealInput = { name: string; effort: Effort; ingredients: string[]; steps: string; thaw: string };

function cleanMeal(input: MealInput) {
  const name = String(input.name ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!name) return null;
  return {
    name,
    effort: EFFORTS.includes(input.effort) ? input.effort : "quick",
    ingredients: (Array.isArray(input.ingredients) ? input.ingredients : [])
      .map((i) => String(i).replace(/\s+/g, " ").trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 40),
    steps: String(input.steps ?? "").trim().slice(0, 1000) || null,
    thaw: String(input.thaw ?? "").trim().slice(0, 60) || null,
  };
}

export async function saveMeal(input: MealInput, id?: string): Promise<{ ok: true; meal: Meal } | { ok: false; error: string }> {
  const row = cleanMeal(input);
  if (!row) return { ok: false, error: "Give the meal a name." };
  try {
    const s = await requireSession();
    if (s.memberRole !== "adult") return { ok: false, error: NOT_ADULT };
    const db = supabaseAs(s.token);
    const q = id ? db.from("recipes").update(row).eq("id", id) : db.from("recipes").insert({ ...row, household_id: s.householdId });
    const { data, error } = await q.select(MEAL_COLUMNS).single();
    if (error || !data) return { ok: false, error: SAVE_ERROR };
    refresh();
    return { ok: true, meal: data as Meal };
  } catch {
    return { ok: false, error: SAVE_ERROR };
  }
}

export async function deleteMeal(id: string): Promise<{ ok: boolean }> {
  try {
    const s = await requireSession();
    const { error } = await supabaseAs(s.token).from("recipes").delete().eq("id", id);
    refresh();
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}

export async function addStarterMeals(): Promise<{ ok: boolean; meals: Meal[] }> {
  try {
    const s = await requireSession();
    const { data, error } = await supabaseAs(s.token)
      .from("recipes")
      .insert(STARTER_MEALS.map((m) => ({ ...m, household_id: s.householdId })))
      .select(MEAL_COLUMNS);
    refresh();
    return { ok: !error, meals: (data ?? []) as Meal[] };
  } catch {
    return { ok: false, meals: [] };
  }
}

export type DinnerInput = {
  date: string;
  recipeId?: string | null;
  freeText?: string | null;
  cookId?: string | null;
  mood?: Mood | null;
  /** Thaw and crockpot reminders, timed by the browser in local time. */
  reminders?: { title: string; at: string }[];
};

/** Set one or more nights. Each night's old reminders are replaced with the new ones. */
export async function setDinners(entries: DinnerInput[]): Promise<{ ok: true; dinners: Dinner[] } | { ok: false; error: string }> {
  if (!Array.isArray(entries) || !entries.length || entries.length > 14 || !entries.every((e) => isYmd(e.date)))
    return { ok: false, error: SAVE_ERROR };
  try {
    const s = await requireSession();
    if (s.memberRole !== "adult") return { ok: false, error: NOT_ADULT };
    const db = supabaseAs(s.token);
    const { data, error } = await db
      .from("dinner_plan")
      .upsert(
        entries.map((e) => ({
          household_id: s.householdId,
          date: e.date,
          recipe_id: e.recipeId ?? null,
          free_text: e.recipeId ? null : String(e.freeText ?? "").trim().slice(0, 80) || null,
          cook_id: e.cookId ?? null,
          mood: e.mood === "busy" || e.mood === "energy" ? e.mood : null,
        })),
        { onConflict: "household_id,date" }
      )
      .select(DINNER_COLUMNS);
    if (error || !data) return { ok: false, error: SAVE_ERROR };

    const dinners = data as Dinner[];
    const ids = dinners.map((d) => d.id);
    await db.from("alerts").delete().in("dinner_id", ids);
    const alerts = entries.flatMap((e) => {
      const d = dinners.find((x) => x.date === e.date);
      return (e.reminders ?? [])
        .filter((r) => r && typeof r.title === "string" && !Number.isNaN(Date.parse(r.at)) && Date.parse(r.at) > Date.now())
        .slice(0, 3)
        .map((r) => ({ household_id: s.householdId, owner_id: null, title: r.title.slice(0, 160), due_at: r.at, dinner_id: d!.id }));
    });
    if (alerts.length) await db.from("alerts").insert(alerts);
    refresh();
    return { ok: true, dinners };
  } catch {
    return { ok: false, error: SAVE_ERROR };
  }
}

export async function clearDinner(date: string): Promise<{ ok: boolean }> {
  if (!isYmd(date)) return { ok: false };
  try {
    const s = await requireSession();
    const { error } = await supabaseAs(s.token).from("dinner_plan").delete().eq("date", date);
    refresh();
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}

/**
 * Set someone's pick for a meal: 1 eats it, 0 their own version (with a note),
 * -1 won't eat it, null clears it. Grown-ups can set picks for a kid.
 */
export async function voteMeal(
  recipeId: string,
  vote: 1 | 0 | -1 | null,
  memberId?: string,
  note?: string
): Promise<{ ok: boolean }> {
  try {
    const s = await requireSession();
    const who = memberId ?? s.memberId;
    if (who !== s.memberId && s.memberRole !== "adult") return { ok: false };
    const db = supabaseAs(s.token);
    const { error } =
      vote === null
        ? await db.from("meal_votes").delete().eq("recipe_id", recipeId).eq("member_id", who)
        : await db.from("meal_votes").upsert(
            {
              household_id: s.householdId,
              recipe_id: recipeId,
              member_id: who,
              vote: vote === 1 || vote === -1 ? vote : 0,
              note: vote === 0 ? String(note ?? "").trim().slice(0, 80) || null : null,
            },
            { onConflict: "recipe_id,member_id" }
          );
    revalidatePath("/galley");
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}

/** Put the week's ingredients on Supply Run. Duplicates already on the list are skipped. */
export async function addIngredients(items: { name: string; note?: string }[]): Promise<{ ok: boolean; added: number }> {
  if (!Array.isArray(items) || items.length > 120) return { ok: false, added: 0 };
  try {
    const a = await requireActor();
    const db = supabaseAs(a.token);
    let added = 0;
    let ok = true;
    for (const i of items) {
      const name = String(i.name ?? "").replace(/\s+/g, " ").trim();
      if (!name || name.length > 120) continue;
      const { data, error } = await db.rpc("wp_add_list_item", { item_name: name, item_note: i.note ?? null });
      if (error) ok = false;
      else if (!data?.existed) added++;
    }
    revalidatePath("/supply");
    revalidatePath("/log");
    return { ok, added };
  } catch {
    return { ok: false, added: 0 };
  }
}

/** Set where an item gets bought (and its aisle), and remember it for next time. */
export async function setItemPlace(
  id: string,
  name: string,
  place: { store?: string | null; section?: string | null },
  remember = true
): Promise<{ ok: boolean }> {
  const patch: { store?: string | null; section?: string | null } = {};
  if ("store" in place) {
    if (place.store !== null && !STORES.some((s) => s.id === place.store)) return { ok: false };
    patch.store = place.store ?? null;
  }
  if ("section" in place) {
    if (place.section !== null && !(SECTIONS as readonly string[]).includes(place.section ?? "")) return { ok: false };
    patch.section = place.section ?? null;
  }
  try {
    const a = await requireActor();
    const db = supabaseAs(a.token);
    const { error } = await db.from("list_items").update(patch).eq("id", id);
    if (error) return { ok: false };
    if (remember) {
      const like = name.replace(/[\\%_]/g, (c) => `\\${c}`);
      await db.from("usual_items").update(patch).ilike("name", like);
    }
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
