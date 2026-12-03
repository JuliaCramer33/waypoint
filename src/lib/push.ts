import "server-only";
import webpush from "web-push";
import { supabaseAdmin } from "./supabase";

export type Sub = {
  id: string;
  member_id: string;
  household_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  tz: string;
  quiet_start: number;
  quiet_end: number;
};
export const SUB_COLUMNS = "id, member_id, household_id, endpoint, p256dh, auth, tz, quiet_start, quiet_end";

export type PushMessage = { title: string; body?: string; url?: string; tag?: string };

let keys: { publicKey: string; privateKey: string } | null = null;

/**
 * The app's Web Push keys. Made on the server the first time they're needed and
 * kept in app_secrets, which no signed-in role can read; they never pass through
 * a person or the browser (only the public half does).
 */
export async function vapidKeys() {
  if (keys) return keys;
  const db = supabaseAdmin();
  const read = async () => {
    const { data } = await db.from("app_secrets").select("name, value").in("name", ["vapid_public", "vapid_private"]);
    const m = Object.fromEntries((data ?? []).map((r) => [r.name, r.value]));
    return m.vapid_public && m.vapid_private ? { publicKey: m.vapid_public as string, privateKey: m.vapid_private as string } : null;
  };
  let k = await read();
  if (!k) {
    const fresh = webpush.generateVAPIDKeys();
    // If two requests race, the first insert wins and both read it back.
    await db.from("app_secrets").upsert(
      [
        { name: "vapid_public", value: fresh.publicKey },
        { name: "vapid_private", value: fresh.privateKey },
      ],
      { onConflict: "name", ignoreDuplicates: true }
    );
    k = await read();
  }
  if (!k) throw new Error("push keys unavailable");
  keys = k;
  return k;
}

let cron: string | null = null;
/** The scheduler's shared secret, generated inside Supabase Vault. */
export async function cronSecret() {
  if (cron) return cron;
  const { data } = await supabaseAdmin().rpc("wp_cron_secret");
  if (typeof data !== "string" || data.length < 32) throw new Error("cron secret unavailable");
  cron = data;
  return cron;
}

/** Send to one device. Gone subscriptions (the person turned notifications off) are removed. */
export async function sendPush(sub: Sub, msg: PushMessage): Promise<boolean> {
  const k = await vapidKeys();
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(msg),
      {
        TTL: 60 * 60 * 6,
        urgency: "normal",
        // How push services reach the sender: the app's own address, no personal email.
        vapidDetails: { subject: "https://waypoint-juliacramer33.vercel.app", publicKey: k.publicKey, privateKey: k.privateKey },
      }
    );
    await supabaseAdmin().from("push_subscriptions").update({ last_ok_at: new Date().toISOString() }).eq("id", sub.id);
    return true;
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) await supabaseAdmin().from("push_subscriptions").delete().eq("id", sub.id);
    return false;
  }
}
