"use server";

import { requireActor, signSupabaseToken } from "@/lib/session";
import { supabaseAs } from "@/lib/supabase";
import type { AgendaItem } from "@/lib/agenda";

const DAY = 24 * 60 * 60 * 1000;

/**
 * Everything dated between two calendar days (inclusive). Timed items are
 * fetched with a day of padding on each side because the server doesn't know
 * the device's time zone; the browser buckets them into local days.
 * RLS decides what this person may see: sims only for their owner, private
 * reminders only for theirs, nothing personal on the counter's Bridge.
 */
export async function loadAgenda(
  from: string,
  to: string,
  scope: "me" | "household" = "me"
): Promise<{ ok: boolean; items: AgendaItem[] }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return { ok: false, items: [] };
  try {
    const a = await householdIf(scope === "household");
    const db = supabaseAs(a.token);
    const lo = new Date(Date.parse(from) - DAY).toISOString();
    const hi = new Date(Date.parse(to) + 2 * DAY).toISOString();

    const [events, dinners, alerts, sims] = await Promise.all([
      db.from("calendar_cache").select("id, title, starts_at, all_day, member_id").gte("starts_at", lo).lt("starts_at", hi),
      db.from("dinner_plan").select("id, date, free_text, cook_id, recipes(name)").gte("date", from).lte("date", to),
      db.from("alerts").select("id, title, due_at, owner_id, done_at").not("due_at", "is", null).gte("due_at", lo).lt("due_at", hi),
      a.memberId
        ? db.from("sim_schedule").select("id, date, is_rest, member_id, sims(name, minutes)").gte("date", from).lte("date", to)
        : Promise.resolve({ data: [], error: null }),
    ]);

    const items: AgendaItem[] = [];
    for (const e of events.data ?? [])
      items.push({
        id: `event:${e.id}`,
        kind: "event",
        title: e.title,
        ...(e.all_day ? { date: e.starts_at.slice(0, 10) } : { at: e.starts_at }),
        allDay: e.all_day,
        ownerId: e.member_id,
      });
    for (const d of dinners.data ?? []) {
      const recipe = d.recipes as unknown as { name: string } | null;
      items.push({
        id: `dinner:${d.id}`,
        kind: "dinner",
        title: `Dinner: ${recipe?.name ?? d.free_text ?? "TBD"}`,
        date: d.date,
        allDay: true,
        ownerId: d.cook_id,
      });
    }
    for (const r of alerts.data ?? [])
      items.push({ id: `alert:${r.id}`, kind: "alert", title: r.title, at: r.due_at!, allDay: false, ownerId: r.owner_id, done: Boolean(r.done_at) });
    for (const s of sims.data ?? []) {
      const sim = (s as { sims: unknown }).sims as { name: string; minutes: number } | null;
      items.push({
        id: `sim:${s.id}`,
        kind: "sim",
        title: s.is_rest ? "Rest day" : `${sim?.name ?? "Sim"}${sim ? ` · ${sim.minutes} min` : ""}`,
        date: s.date,
        allDay: true,
        ownerId: s.member_id,
      });
    }
    const ok = !events.error && !dinners.error && !alerts.error && !sims.error;
    return { ok, items };
  } catch {
    return { ok: false, items: [] };
  }
}

/** Mark a reminder done (or not). RLS keeps people to their own and the household's. */
export async function setAlertDone(
  id: string,
  done: boolean,
  scope: "me" | "household" = "me"
): Promise<{ ok: boolean }> {
  try {
    const a = await householdIf(scope === "household");
    const { error } = await supabaseAs(a.token)
      .from("alerts")
      .update({ done_at: done ? new Date().toISOString() : null })
      .eq("id", id);
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}

/** The caller, or (asked for the shared view) the caller narrowed to household-only access. */
async function householdIf(household: boolean) {
  const a = await requireActor();
  if (!household || !a.memberId) return a;
  return { ...a, memberId: null, token: await signSupabaseToken(a.householdId, null, 60 * 10) };
}
