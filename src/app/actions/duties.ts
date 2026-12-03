"use server";

import { revalidatePath } from "next/cache";
import { requireActor } from "@/lib/session";
import { supabaseAs } from "@/lib/supabase";
import { DUTY_COLUMNS, type Duty, type DutyKind, type DutyLog } from "@/lib/duties";

const SAVE_ERROR = "Couldn't save. Check your connection and try again.";
const KINDS: DutyKind[] = ["todo", "chore", "homework"];

export type NewDuty = {
  kind: DutyKind;
  title: string;
  assigneeId: string | null;
  dueOn?: string | null;
  repeatDays?: number[];
  subject?: string | null;
  notes?: string | null;
  xp?: number;
};

export async function addDuty(input: NewDuty): Promise<{ ok: true; duty: Duty } | { ok: false; error: string }> {
  const title = String(input.title ?? "").replace(/\s+/g, " ").trim();
  if (!title) return { ok: false, error: "Give it a name." };
  if (title.length > 160) return { ok: false, error: "Keep the name under 160 characters." };
  if (!KINDS.includes(input.kind)) return { ok: false, error: "Pick To-do, Chore or Homework." };
  const due = input.dueOn && /^\d{4}-\d{2}-\d{2}$/.test(input.dueOn) ? input.dueOn : null;
  const days = [...new Set((input.repeatDays ?? []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))];
  const xp = input.kind === "chore" ? Math.max(0, Math.min(500, Math.round(Number(input.xp ?? 10)) || 0)) : 0;

  try {
    const a = await requireActor();
    const { data, error } = await supabaseAs(a.token)
      .from("duties")
      .insert({
        household_id: a.householdId,
        kind: input.kind,
        title,
        assignee_id: input.assigneeId || null,
        due_on: input.kind === "chore" ? null : due,
        repeat_days: input.kind === "chore" ? days : [],
        subject: input.kind === "homework" ? input.subject?.trim().slice(0, 60) || null : null,
        notes: input.notes?.trim().slice(0, 1000) || null,
        xp,
      })
      .select(DUTY_COLUMNS)
      .single();
    if (error) {
      // RLS: kids can only add duties for themselves or the whole household.
      if (error.code === "42501") return { ok: false, error: "Only grown-ups can give someone else a duty." };
      return { ok: false, error: SAVE_ERROR };
    }
    revalidatePath("/duties");
    revalidatePath("/log");
    return { ok: true, duty: data as Duty };
  } catch {
    return { ok: false, error: SAVE_ERROR };
  }
}

export async function deleteDuty(id: string): Promise<{ ok: boolean }> {
  try {
    const a = await requireActor();
    const { data, error } = await supabaseAs(a.token).from("duties").delete().eq("id", id).select("id");
    revalidatePath("/duties");
    return { ok: !error && (data?.length ?? 0) > 0 };
  } catch {
    return { ok: false };
  }
}

/** The roster: everything open, plus what was finished in the last two weeks. */
export async function loadRoster(): Promise<{ ok: boolean; duties: Duty[]; logs: DutyLog[] }> {
  try {
    const a = await requireActor();
    const db = supabaseAs(a.token);
    const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
    const [duties, logs] = await Promise.all([
      db
        .from("duties")
        .select(DUTY_COLUMNS)
        .or(`done_at.is.null,done_at.gte.${since.toISOString()}`)
        .order("due_on", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: false }),
      db.from("duty_logs").select("duty_id, on_date, member_id, xp").gte("on_date", since.toISOString().slice(0, 10)),
    ]);
    return {
      ok: !duties.error && !logs.error,
      duties: (duties.data ?? []) as Duty[],
      logs: (logs.data ?? []) as DutyLog[],
    };
  } catch {
    return { ok: false, duties: [], logs: [] };
  }
}

/**
 * The caller's open to-dos and homework (theirs and the household's), soonest
 * due first and undated last. Feeds the Duty Roster card on Captain's Log.
 */
export async function loadOpenDuties(limit = 20): Promise<{ ok: boolean; duties: Duty[] }> {
  try {
    const a = await requireActor();
    let q = supabaseAs(a.token)
      .from("duties")
      .select(DUTY_COLUMNS)
      .neq("kind", "chore")
      .is("done_at", null)
      .order("due_on", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(limit);
    q = a.memberId ? q.or(`assignee_id.eq.${a.memberId},assignee_id.is.null`) : q.is("assignee_id", null);
    const { data, error } = await q;
    return { ok: !error, duties: (data ?? []) as Duty[] };
  } catch {
    return { ok: false, duties: [] };
  }
}
