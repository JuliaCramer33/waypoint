"use server";

import { revalidatePath } from "next/cache";
import { requireActor, requireSession } from "@/lib/session";
import { supabaseAs } from "@/lib/supabase";
import { ALERT_COLUMNS, ruleFor, type Alert, type Repeat } from "@/lib/alerts";
import { validTz } from "@/lib/zoned";
import { finishAlert } from "@/lib/alertsServer";
import { sendPush, SUB_COLUMNS, vapidKeys, type Sub } from "@/lib/push";

const SAVE_ERROR = "Couldn't save. Check your connection and try again.";
const refresh = () => {
  revalidatePath("/alerts");
  revalidatePath("/log");
  revalidatePath("/plan");
  revalidatePath("/bridge");
};

/** Mine and the household's, open ones plus anything finished in the last week. */
export async function loadAlerts(): Promise<{ ok: boolean; alerts: Alert[] }> {
  try {
    const s = await requireSession();
    const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
    const { data, error } = await supabaseAs(s.token)
      .from("alerts")
      .select(ALERT_COLUMNS)
      .or(`done_at.is.null,done_at.gte.${weekAgo}`)
      .order("due_at", { ascending: true, nullsFirst: false });
    return { ok: !error, alerts: (data ?? []) as Alert[] };
  } catch {
    return { ok: false, alerts: [] };
  }
}

export type NewAlert = { title: string; dueAt: string | null; forHousehold: boolean; repeat: Repeat; push: boolean; tz: string };

export async function addAlert(input: NewAlert): Promise<{ ok: true; alert: Alert } | { ok: false; error: string }> {
  const title = String(input.title ?? "").replace(/\s+/g, " ").trim();
  if (!title) return { ok: false, error: "What should the reminder say?" };
  if (title.length > 160) return { ok: false, error: "Keep it under 160 characters." };
  const due = input.dueAt && !Number.isNaN(Date.parse(input.dueAt)) ? new Date(input.dueAt) : null;
  const repeat: Repeat = ["none", "daily", "weekdays", "weekly"].includes(input.repeat) ? input.repeat : "none";
  if (repeat !== "none" && !due) return { ok: false, error: "A repeating reminder needs a date and time." };
  try {
    const s = await requireSession();
    const { data, error } = await supabaseAs(s.token)
      .from("alerts")
      .insert({
        household_id: s.householdId,
        owner_id: input.forHousehold ? null : s.memberId,
        title,
        due_at: due?.toISOString() ?? null,
        repeat_rule: ruleFor(repeat, due),
        push: Boolean(input.push) && Boolean(due),
        tz: validTz(input.tz),
      })
      .select(ALERT_COLUMNS)
      .single();
    if (error || !data) return { ok: false, error: SAVE_ERROR };
    refresh();
    return { ok: true, alert: data as Alert };
  } catch {
    return { ok: false, error: SAVE_ERROR };
  }
}

/**
 * Mark an alert done. A repeating one moves to its next time instead.
 * Works from the counter too (RLS keeps that to household alerts).
 */
export async function completeAlert(id: string, done: boolean): Promise<{ ok: boolean; nextAt?: string | null }> {
  try {
    const a = await requireActor();
    const r = await finishAlert(supabaseAs(a.token), id, done);
    refresh();
    return r;
  } catch {
    return { ok: false };
  }
}

export async function deleteAlert(id: string): Promise<{ ok: boolean }> {
  try {
    const s = await requireSession();
    const { error } = await supabaseAs(s.token).from("alerts").delete().eq("id", id);
    refresh();
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}

// ——— This device's notifications ———

export type SubInput = { endpoint: string; keys: { p256dh: string; auth: string }; tz: string };

export async function savePushSubscription(sub: SubInput): Promise<{ ok: boolean }> {
  if (!sub || typeof sub.endpoint !== "string" || !/^https:\/\//.test(sub.endpoint) || sub.endpoint.length > 1000) return { ok: false };
  if (typeof sub.keys?.p256dh !== "string" || typeof sub.keys?.auth !== "string") return { ok: false };
  try {
    const s = await requireSession();
    const db = supabaseAs(s.token);
    // A device moves to whoever turned notifications on last (a shared tablet changing hands).
    await db.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    const { error } = await db.from("push_subscriptions").insert({
      household_id: s.householdId,
      member_id: s.memberId,
      endpoint: sub.endpoint,
      p256dh: sub.keys.p256dh.slice(0, 200),
      auth: sub.keys.auth.slice(0, 200),
      tz: validTz(sub.tz),
    });
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}

export async function removePushSubscription(endpoint: string): Promise<{ ok: boolean }> {
  try {
    const s = await requireSession();
    const { error } = await supabaseAs(s.token).from("push_subscriptions").delete().eq("endpoint", endpoint);
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}

/** Is this device signed up for this person? */
export async function hasPushSubscription(endpoint: string): Promise<boolean> {
  try {
    const s = await requireSession();
    const { data } = await supabaseAs(s.token).from("push_subscriptions").select("id").eq("endpoint", endpoint).maybeSingle();
    return Boolean(data);
  } catch {
    return false;
  }
}

export async function sendTestPush(endpoint: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const s = await requireSession();
    const { data } = await supabaseAs(s.token).from("push_subscriptions").select(SUB_COLUMNS).eq("endpoint", endpoint).maybeSingle();
    if (!data) return { ok: false, error: "This device isn't signed up. Turn notifications on first." };
    const ok = await sendPush(data as Sub, { title: "Waypoint", body: "Test from the ship's computer. Notifications are working.", url: "/alerts", tag: "test" });
    return ok ? { ok } : { ok, error: "The phone didn't accept it. Try turning notifications off and on again." };
  } catch {
    return { ok: false, error: "Couldn't send. Try again." };
  }
}

/** The public half of the push key, which the browser needs to sign up. */
export async function pushPublicKey(): Promise<string | null> {
  try {
    await requireSession();
    return (await vapidKeys()).publicKey;
  } catch {
    return null;
  }
}
