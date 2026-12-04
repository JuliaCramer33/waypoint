"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/session";
import { supabaseAs } from "@/lib/supabase";
import {
  BENTO_SLOTS,
  DEFAULT_GOALS,
  ENTRY_COLUMNS,
  FOOD_COLUMNS,
  KIND_LABEL,
  num,
  STARTER_FOODS,
  type BentoSlot,
  type Entry,
  type Food,
  type FoodKind,
  type Goals,
  type Slot,
} from "@/lib/rations";

const SAVE_ERROR = "Couldn't save. Check your connection and try again.";
const isYmd = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const SLOTS: Slot[] = ["breakfast", "morning", "lunch", "afternoon", "dinner", "drink", "water", "bento"];
const clean = (s: unknown, max: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const grams = (n: unknown, max: number) => Math.min(max, Math.max(0, num(n)));

export type RationsData = { ok: boolean; foods: Food[]; entries: Entry[]; goals: Goals };

export async function loadRations(from: string, to: string): Promise<RationsData> {
  const empty = { ok: false, foods: [], entries: [], goals: DEFAULT_GOALS };
  if (!isYmd(from) || !isYmd(to)) return empty;
  try {
    const s = await requireSession();
    const db = supabaseAs(s.token);
    const [foods, entries, plan] = await Promise.all([
      db.from("ration_foods").select(FOOD_COLUMNS).eq("member_id", s.memberId).order("name"),
      db.from("ration_meals").select(ENTRY_COLUMNS).eq("member_id", s.memberId).gte("date", from).lte("date", to).order("created_at"),
      db.from("ration_plans").select("protein_goal, fiber_goal, water_goal, bento_days").eq("member_id", s.memberId).maybeSingle(),
    ]);
    const n = <T extends { protein: unknown; fiber: unknown }>(r: T) => ({ ...r, protein: num(r.protein), fiber: num(r.fiber) });
    return {
      ok: !foods.error && !entries.error && !plan.error,
      foods: (foods.data ?? []).map(n) as Food[],
      entries: (entries.data ?? []).map(n) as Entry[],
      goals: (plan.data as Goals | null) ?? DEFAULT_GOALS,
    };
  } catch {
    return empty;
  }
}

export async function addStarterFoods(): Promise<{ ok: boolean; foods: Food[] }> {
  try {
    const s = await requireSession();
    const db = supabaseAs(s.token);
    const { data: have } = await db.from("ration_foods").select("name").eq("member_id", s.memberId);
    const names = new Set((have ?? []).map((r) => r.name.toLowerCase()));
    const rows = STARTER_FOODS.filter((f) => !names.has(f.name.toLowerCase())).map((f) => ({
      ...f,
      household_id: s.householdId,
      member_id: s.memberId,
    }));
    if (rows.length) {
      const { error } = await db.from("ration_foods").insert(rows);
      if (error) return { ok: false, foods: [] };
    }
    const { data } = await db.from("ration_foods").select(FOOD_COLUMNS).eq("member_id", s.memberId).order("name");
    revalidatePath("/rations");
    return { ok: true, foods: (data ?? []).map((r) => ({ ...r, protein: num(r.protein), fiber: num(r.fiber) })) as Food[] };
  } catch {
    return { ok: false, foods: [] };
  }
}

export type FoodInput = {
  name: string;
  kind: FoodKind;
  bento: BentoSlot | null;
  protein: number;
  fiber: number;
  serving: string;
  favorite?: boolean;
};

export async function saveFood(input: FoodInput, id?: string): Promise<{ ok: true; food: Food } | { ok: false; error: string }> {
  const name = clean(input.name, 80);
  if (!name) return { ok: false, error: "Give it a name." };
  if (!(input.kind in KIND_LABEL)) return { ok: false, error: "Pick what kind of food it is." };
  const row = {
    name,
    kind: input.kind,
    bento: input.kind === "snack" && BENTO_SLOTS.includes(input.bento as BentoSlot) ? input.bento : null,
    protein: grams(input.protein, 200),
    fiber: grams(input.fiber, 100),
    serving: clean(input.serving, 60) || null,
    ...(input.favorite === undefined ? {} : { favorite: Boolean(input.favorite) }),
  };
  try {
    const s = await requireSession();
    const db = supabaseAs(s.token);
    const q = id
      ? db.from("ration_foods").update(row).eq("id", id).eq("member_id", s.memberId)
      : db.from("ration_foods").insert({ ...row, household_id: s.householdId, member_id: s.memberId });
    const { data, error } = await q.select(FOOD_COLUMNS).single();
    if (error || !data) return { ok: false, error: SAVE_ERROR };
    revalidatePath("/rations");
    return { ok: true, food: { ...data, protein: num(data.protein), fiber: num(data.fiber) } as Food };
  } catch {
    return { ok: false, error: SAVE_ERROR };
  }
}

export async function setFavorite(id: string, favorite: boolean): Promise<{ ok: boolean }> {
  try {
    const s = await requireSession();
    const { error } = await supabaseAs(s.token).from("ration_foods").update({ favorite }).eq("id", id).eq("member_id", s.memberId);
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}

export async function deleteFood(id: string): Promise<{ ok: boolean }> {
  try {
    const s = await requireSession();
    const { error } = await supabaseAs(s.token).from("ration_foods").delete().eq("id", id).eq("member_id", s.memberId);
    revalidatePath("/rations");
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}

export type LogInput =
  | { date: string; slot: Slot; foodId: string }
  | { date: string; slot: Slot; name: string; protein: number; fiber: number }
  | { date: string; slot: "water" };

/**
 * One tap: log a food from the library, a one-off, or a cup of water. Bento
 * rows are planned (not yet eaten) until they're tapped.
 */
export async function logEntry(input: LogInput): Promise<{ ok: true; entry: Entry } | { ok: false; error: string }> {
  if (!isYmd(input.date) || !SLOTS.includes(input.slot)) return { ok: false, error: SAVE_ERROR };
  try {
    const s = await requireSession();
    const db = supabaseAs(s.token);
    let row: { name: string; food_id: string | null; protein: number; fiber: number };
    if (input.slot === "water") row = { name: "Water", food_id: null, protein: 0, fiber: 0 };
    else if ("foodId" in input) {
      const { data: f } = await db.from("ration_foods").select("id, name, protein, fiber").eq("id", input.foodId).eq("member_id", s.memberId).maybeSingle();
      if (!f) return { ok: false, error: "That food isn't in your list anymore." };
      row = { name: f.name, food_id: f.id, protein: num(f.protein), fiber: num(f.fiber) };
    } else {
      const name = clean(input.name, 80);
      if (!name) return { ok: false, error: "What did you have?" };
      row = { name, food_id: null, protein: grams(input.protein, 200), fiber: grams(input.fiber, 100) };
    }
    const planned = input.slot === "bento";
    const { data, error } = await db
      .from("ration_meals")
      .insert({
        ...row,
        household_id: s.householdId,
        member_id: s.memberId,
        date: input.date,
        slot: input.slot,
        logged: !planned,
        logged_at: planned ? null : new Date().toISOString(),
      })
      .select(ENTRY_COLUMNS)
      .single();
    if (error || !data) return { ok: false, error: SAVE_ERROR };
    return { ok: true, entry: { ...data, protein: num(data.protein), fiber: num(data.fiber) } as Entry };
  } catch {
    return { ok: false, error: SAVE_ERROR };
  }
}

/** Tick a bento item eaten (or not yet). */
export async function setEaten(id: string, eaten: boolean): Promise<{ ok: boolean }> {
  try {
    const s = await requireSession();
    const { error } = await supabaseAs(s.token)
      .from("ration_meals")
      .update({ logged: eaten, logged_at: eaten ? new Date().toISOString() : null })
      .eq("id", id)
      .eq("member_id", s.memberId)
      .eq("slot", "bento");
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}

export async function removeEntry(id: string): Promise<{ ok: boolean }> {
  try {
    const s = await requireSession();
    const { error } = await supabaseAs(s.token).from("ration_meals").delete().eq("id", id).eq("member_id", s.memberId);
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}

export async function saveGoals(g: Goals): Promise<{ ok: true; goals: Goals } | { ok: false; error: string }> {
  const clamp = (v: unknown, lo: number, hi: number, d: number) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
  };
  const goals: Goals = {
    protein_goal: clamp(g.protein_goal, 20, 300, 95),
    fiber_goal: clamp(g.fiber_goal, 5, 80, 25),
    water_goal: clamp(g.water_goal, 0, 20, 8),
    bento_days: Boolean(g.bento_days),
  };
  try {
    const s = await requireSession();
    const { error } = await supabaseAs(s.token)
      .from("ration_plans")
      .upsert({ ...goals, household_id: s.householdId, member_id: s.memberId }, { onConflict: "member_id" });
    if (error) return { ok: false, error: SAVE_ERROR };
    revalidatePath("/rations");
    return { ok: true, goals };
  } catch {
    return { ok: false, error: SAVE_ERROR };
  }
}
