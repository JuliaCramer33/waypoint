import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Everything a crew member has earned: chores plus sims. */
export async function totalXp(db: SupabaseClient, memberId: string): Promise<number> {
  const [chores, sims] = await Promise.all([
    db.from("duty_logs").select("xp").eq("member_id", memberId),
    db.from("sim_logs").select("xp_awarded").eq("member_id", memberId),
  ]);
  return (
    (chores.data ?? []).reduce((n, r) => n + (r.xp ?? 0), 0) +
    (sims.data ?? []).reduce((n, r) => n + (r.xp_awarded ?? 0), 0)
  );
}

