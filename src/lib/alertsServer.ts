import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { nextOccurrence } from "./zoned";

/** Done, or for a repeating alert, moved to its next time. RLS on `db` decides who may. */
export async function finishAlert(db: SupabaseClient, id: string, done: boolean): Promise<{ ok: boolean; nextAt?: string | null }> {
  const { data: row } = await db.from("alerts").select("id, due_at, repeat_rule, tz").eq("id", id).maybeSingle();
  if (!row) return { ok: false };
  if (done && row.repeat_rule && row.due_at) {
    const next = nextOccurrence(row.due_at, row.repeat_rule, row.tz ?? "UTC");
    const { error } = await db.from("alerts").update({ due_at: next, pushed_at: null }).eq("id", id);
    return { ok: !error, nextAt: next };
  }
  const { error } = await db.from("alerts").update({ done_at: done ? new Date().toISOString() : null }).eq("id", id);
  return { ok: !error };
}
