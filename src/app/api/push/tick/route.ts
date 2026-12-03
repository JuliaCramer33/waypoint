import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { cronSecret, sendPush, SUB_COLUMNS, type Sub } from "@/lib/push";
import { daysBetween, isQuiet, localParts } from "@/lib/zoned";
import { dutyTitle, type Duty } from "@/lib/duties";

export const dynamic = "force-dynamic";

const STALE_MS = 12 * 60 * 60 * 1000; // an alert more than 12 hours late is not worth a buzz
const DUTY_HOUR = 16; // duty reminders go out from 4 PM local

async function authorized(req: Request) {
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${await cronSecret()}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Once a push is logged it never goes again. Returns false if it was already sent. */
async function claim(key: string) {
  const { error } = await supabaseAdmin().from("push_log").insert({ key });
  return !error;
}

/**
 * Called every few minutes by the database scheduler (pg_cron + pg_net).
 * Sends due Ship's Alerts and duty reminders, respecting each device's quiet hours.
 */
export async function POST(req: Request) {
  try {
    if (!(await authorized(req))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }

  const db = supabaseAdmin();
  const now = new Date();
  const { data: subRows } = await db.from("push_subscriptions").select(SUB_COLUMNS);
  const subs = (subRows ?? []) as Sub[];
  let sent = 0;

  // ——— Ship's Alerts ———
  const { data: alerts } = await db
    .from("alerts")
    .select("id, household_id, owner_id, title, due_at, dinner_id, dinner_plan(cook_id)")
    .eq("push", true)
    .is("done_at", null)
    .is("pushed_at", null)
    .lte("due_at", now.toISOString())
    .limit(200);
  for (const a of alerts ?? []) {
    if (now.getTime() - Date.parse(a.due_at!) > STALE_MS) {
      await db.from("alerts").update({ pushed_at: now.toISOString() }).eq("id", a.id);
      continue;
    }
    // Thaw and crockpot reminders go to the cook; other household alerts to everyone's devices.
    const cook = (a.dinner_plan as unknown as { cook_id: string | null } | null)?.cook_id ?? null;
    const target = a.owner_id ?? (a.dinner_id ? cook : null);
    const to = subs.filter((s) => s.household_id === a.household_id && (!target || s.member_id === target));
    let waiting = false;
    for (const s of to) {
      if (isQuiet(now, s.tz, s.quiet_start, s.quiet_end)) {
        waiting = true;
        continue;
      }
      if (!(await claim(`alert:${a.id}:${a.due_at}:${s.id}`))) continue;
      if (await sendPush(s, { title: a.title, body: a.owner_id ? "Ship's Alert" : "Ship's Alert for the household", url: "/alerts", tag: `alert-${a.id}` })) sent++;
    }
    if (!waiting) await db.from("alerts").update({ pushed_at: now.toISOString() }).eq("id", a.id);
  }

  // ——— Duty and homework reminders: 3 days and 1 day before, to the assignee ———
  const today = now.toISOString().slice(0, 10);
  const soon = new Date(now.getTime() + 5 * 86400000).toISOString().slice(0, 10);
  const { data: duties } = await db
    .from("duties")
    .select("id, household_id, kind, title, subject, assignee_id, due_on")
    .neq("kind", "chore")
    .is("done_at", null)
    .eq("remind", true)
    .not("assignee_id", "is", null)
    .gte("due_on", today)
    .lte("due_on", soon);
  for (const s of subs) {
    const local = localParts(now, s.tz);
    if (local.h < DUTY_HOUR || isQuiet(now, s.tz, s.quiet_start, s.quiet_end)) continue;
    for (const d of (duties ?? []) as Pick<Duty, "id" | "kind" | "title" | "subject" | "assignee_id" | "due_on">[]) {
      if (d.assignee_id !== s.member_id || !d.due_on) continue;
      const days = daysBetween(local.ymd, d.due_on);
      if (days !== 1 && days !== 3) continue;
      if (!(await claim(`duty:${d.id}:${d.due_on}:${days}:${s.id}`))) continue;
      const what = dutyTitle(d as Duty);
      const msg = { title: days === 1 ? `Due tomorrow: ${what}` : `Due in 3 days: ${what}`, body: d.kind === "homework" ? "Homework" : "Duty Roster", url: "/duties", tag: `duty-${d.id}` };
      if (await sendPush(s, msg)) sent++;
    }
  }

  // Keep the send log small.
  await db.from("push_log").delete().lt("sent_at", new Date(now.getTime() - 30 * 86400000).toISOString());
  return NextResponse.json({ ok: true, sent });
}
