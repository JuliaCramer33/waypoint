"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/session";
import { supabaseAs } from "@/lib/supabase";
import {
  CATEGORY_LABEL,
  IMPACT_LABEL,
  SIM_COLUMNS,
  STARTER_SIMS,
  type Impact,
  type Move,
  type PlanDay,
  type Sim,
  type SimCategory,
  type SimLog,
} from "@/lib/sims";

const SAVE_ERROR = "Couldn't save. Check your connection and try again.";
const isYmd = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const refresh = () => {
  revalidatePath("/sims");
  revalidatePath("/log");
  revalidatePath("/plan");
};

export type SimsData = { ok: boolean; sims: Sim[]; plan: PlanDay[]; logs: SimLog[] };

/** The shared bank plus this person's plan and logs around [from, to]. */
export async function loadSims(from: string, to: string): Promise<SimsData> {
  if (!isYmd(from) || !isYmd(to)) return { ok: false, sims: [], plan: [], logs: [] };
  try {
    const s = await requireSession();
    const db = supabaseAs(s.token);
    const [sims, plan, logs] = await Promise.all([
      db.from("sims").select(SIM_COLUMNS).order("category").order("name"),
      db.from("sim_schedule").select("date, sim_id, is_rest").gte("date", from).lte("date", to),
      db.from("sim_logs").select("sim_id, on_date, xp_awarded").eq("member_id", s.memberId).gte("on_date", from).lte("on_date", to),
    ]);
    return {
      ok: !sims.error && !plan.error && !logs.error,
      sims: (sims.data ?? []) as Sim[],
      plan: (plan.data ?? []) as PlanDay[],
      logs: (logs.data ?? []) as SimLog[],
    };
  } catch {
    return { ok: false, sims: [], plan: [], logs: [] };
  }
}

function cleanMoves(moves: unknown): Move[] {
  if (!Array.isArray(moves)) return [];
  return moves
    .slice(0, 30)
    .map((m) => {
      const o = (m ?? {}) as Record<string, unknown>;
      const video = typeof o.video === "string" && /^https?:\/\//i.test(o.video.trim()) ? o.video.trim().slice(0, 500) : undefined;
      const sets = Number(o.sets);
      return {
        name: String(o.name ?? "").trim().slice(0, 80),
        ...(Number.isInteger(sets) && sets > 0 && sets <= 50 ? { sets } : {}),
        ...(String(o.amount ?? "").trim() ? { amount: String(o.amount).trim().slice(0, 40) } : {}),
        ...(String(o.notes ?? "").trim() ? { notes: String(o.notes).trim().slice(0, 200) } : {}),
        ...(video ? { video } : {}),
      };
    })
    .filter((m) => m.name);
}

export type SimInput = { name: string; category: SimCategory; minutes: number; impact: Impact; xp: number; moves: Move[] };

export async function saveSim(input: SimInput, id?: string): Promise<{ ok: true; sim: Sim } | { ok: false; error: string }> {
  const name = String(input.name ?? "").replace(/\s+/g, " ").trim();
  if (!name) return { ok: false, error: "Give the sim a name." };
  if (!(input.category in CATEGORY_LABEL)) return { ok: false, error: "Pick a category." };
  if (!(input.impact in IMPACT_LABEL)) return { ok: false, error: "Pick an impact level." };
  const row = {
    name: name.slice(0, 80),
    category: input.category,
    impact: input.impact,
    minutes: Math.max(1, Math.min(240, Math.round(Number(input.minutes)) || 30)),
    xp: Math.max(0, Math.min(200, Math.round(Number(input.xp)) || 0)),
    moves: cleanMoves(input.moves),
  };
  try {
    const s = await requireSession();
    const db = supabaseAs(s.token);
    const q = id
      ? db.from("sims").update(row).eq("id", id)
      : db.from("sims").insert({ ...row, household_id: s.householdId });
    const { data, error } = await q.select(SIM_COLUMNS).single();
    if (error || !data) return { ok: false, error: SAVE_ERROR };
    refresh();
    return { ok: true, sim: data as Sim };
  } catch {
    return { ok: false, error: SAVE_ERROR };
  }
}

export async function deleteSim(id: string): Promise<{ ok: boolean }> {
  try {
    const s = await requireSession();
    const { error } = await supabaseAs(s.token).from("sims").delete().eq("id", id);
    refresh();
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}

export async function addStarterSims(): Promise<{ ok: boolean; sims: Sim[] }> {
  try {
    const s = await requireSession();
    const { data, error } = await supabaseAs(s.token)
      .from("sims")
      .insert(STARTER_SIMS.map((x) => ({ ...x, household_id: s.householdId })))
      .select(SIM_COLUMNS);
    refresh();
    return { ok: !error, sims: (data ?? []) as Sim[] };
  } catch {
    return { ok: false, sims: [] };
  }
}

/** Plan a day: a sim, a rest day, or nothing (clears it). Only ever the caller's own schedule. */
export async function planDay(date: string, plan: { simId: string } | { rest: true } | null): Promise<{ ok: boolean }> {
  if (!isYmd(date)) return { ok: false };
  try {
    const s = await requireSession();
    const db = supabaseAs(s.token);
    if (!plan) {
      const { error } = await db.from("sim_schedule").delete().eq("member_id", s.memberId).eq("date", date);
      refresh();
      return { ok: !error };
    }
    const { error } = await db.from("sim_schedule").upsert(
      {
        household_id: s.householdId,
        member_id: s.memberId,
        date,
        sim_id: "simId" in plan ? plan.simId : null,
        is_rest: "rest" in plan,
      },
      { onConflict: "member_id,date" }
    );
    refresh();
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}

/** Finish a sim on the person's local day. XP comes from the sim, set by the database. */
export async function completeSim(simId: string, onDate: string): Promise<{ ok: boolean; xp: number }> {
  if (!isYmd(onDate)) return { ok: false, xp: 0 };
  try {
    const s = await requireSession();
    const { data, error } = await supabaseAs(s.token).rpc("wp_complete_sim", { p_sim: simId, p_on_date: onDate });
    refresh();
    return { ok: !error, xp: Number(data ?? 0) };
  } catch {
    return { ok: false, xp: 0 };
  }
}

export async function undoSim(simId: string, onDate: string): Promise<{ ok: boolean }> {
  if (!isYmd(onDate)) return { ok: false };
  try {
    const s = await requireSession();
    const { error } = await supabaseAs(s.token)
      .from("sim_logs")
      .delete()
      .eq("member_id", s.memberId)
      .eq("sim_id", simId)
      .eq("on_date", onDate);
    refresh();
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}
