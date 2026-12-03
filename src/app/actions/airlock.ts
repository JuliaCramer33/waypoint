"use server";

import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase";
import { verifySecret } from "@/lib/hash";
import { isPin } from "@/lib/crew";
import { currentDevice, setSessionCookie, signSupabaseToken, clearSession } from "@/lib/session";

const MAX_TRIES = 5;
const LOCK_SECONDS = 30;

export type UnlockResult = { ok: true } | { ok: false; error: string; lockedFor?: number };

export async function unlock(memberId: string, pin: string): Promise<UnlockResult> {
  if (!isPin(pin)) return { ok: false, error: "The PIN is 4 digits." };
  const device = await currentDevice();
  if (!device) return { ok: false, error: "This device isn't set up yet." };

  const db = supabaseAdmin();
  const { data: m } = await db
    .from("crew_members")
    .select("id, role, pin_hash, failed_attempts, locked_until")
    .eq("id", memberId)
    .eq("household_id", device.household_id)
    .maybeSingle();
  if (!m) return { ok: false, error: "Couldn't find that crew member." };

  const lockedMs = m.locked_until ? new Date(m.locked_until).getTime() - Date.now() : 0;
  if (lockedMs > 0) {
    const s = Math.ceil(lockedMs / 1000);
    return { ok: false, error: `Too many tries. Wait ${s} seconds.`, lockedFor: s };
  }

  if (!(await verifySecret(pin, m.pin_hash))) {
    const tries = m.failed_attempts + 1;
    const lock = tries >= MAX_TRIES;
    await db
      .from("crew_members")
      .update({
        failed_attempts: lock ? 0 : tries,
        locked_until: lock ? new Date(Date.now() + LOCK_SECONDS * 1000).toISOString() : null,
      })
      .eq("id", m.id);
    return lock
      ? { ok: false, error: `Too many tries. Wait ${LOCK_SECONDS} seconds.`, lockedFor: LOCK_SECONDS }
      : { ok: false, error: "That PIN didn't match. Try again." };
  }

  await db.from("crew_members").update({ failed_attempts: 0, locked_until: null }).eq("id", m.id);
  const seconds = device.unlock_minutes * 60;
  await setSessionCookie(await signSupabaseToken(device.household_id, { id: m.id, role: m.role }, seconds), seconds);
  return { ok: true };
}

export async function lock() {
  await clearSession();
  const device = await currentDevice();
  redirect(device?.counter_mode ? "/bridge" : "/airlock");
}
