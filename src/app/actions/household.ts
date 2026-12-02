"use server";

import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase";
import { hashSecret, verifySecret, newDeviceToken, hashDeviceToken } from "@/lib/hash";
import { isCrewColor, isPin } from "@/lib/crew";
import { cookies } from "next/headers";
import { setDeviceCookie, setSessionCookie, signSupabaseToken } from "@/lib/session";

export type FormState = { error?: string };

/** First run: create the household, the Captain and this device, then open the Airlock. */
export async function setupHousehold(_prev: FormState, form: FormData): Promise<FormState> {
  const household = String(form.get("household") ?? "").trim();
  const passcode = String(form.get("passcode") ?? "");
  const name = String(form.get("name") ?? "").trim();
  const color = form.get("color");
  const pin = form.get("pin");
  const pinConfirm = form.get("pinConfirm");

  if (!household) return { error: "Give the household a name." };
  if (passcode.length < 6) return { error: "The household passcode needs at least 6 characters." };
  if (!name) return { error: "Add the Captain's name." };
  if (!isCrewColor(color)) return { error: "Pick a crew color." };
  if (!isPin(pin)) return { error: "The PIN is 4 digits." };
  if (pin !== pinConfirm) return { error: "The PINs don't match." };

  const db = supabaseAdmin();
  const { count } = await db.from("households").select("id", { count: "exact", head: true });
  if ((count ?? 0) > 0) {
    return { error: "This ship already has a household. Use Join household with the passcode." };
  }

  const { data: hh, error: hhErr } = await db
    .from("households")
    .insert({ name: household, passcode_hash: await hashSecret(passcode) })
    .select("id")
    .single();
  if (hhErr || !hh) return { error: "Couldn't save. Check your connection and try again." };

  const { data: captain, error: cErr } = await db
    .from("crew_members")
    .insert({
      household_id: hh.id,
      name,
      role: "adult",
      is_captain: true,
      crew_color: color,
      pin_hash: await hashSecret(pin),
    })
    .select("id")
    .single();
  if (cErr || !captain) return { error: "Couldn't save. Check your connection and try again." };

  const unlockMinutes = 60 * 24 * 7;
  const token = newDeviceToken();
  await db.from("devices").insert({
    household_id: hh.id,
    device_token_hash: hashDeviceToken(token),
    unlock_minutes: unlockMinutes,
    created_by: captain.id,
  });
  await setDeviceCookie(token);
  await setSessionCookie(
    await signSupabaseToken(hh.id, { id: captain.id, role: "adult" }, unlockMinutes * 60),
    unlockMinutes * 60
  );
  redirect("/log");
}

/** Another phone or the counter tablet joins with the household passcode. */
export async function joinHousehold(_prev: FormState, form: FormData): Promise<FormState> {
  const passcode = String(form.get("passcode") ?? "");
  const shared = form.get("shared") === "on";
  const db = supabaseAdmin();

  const { data: households } = await db.from("households").select("id, passcode_hash").limit(1);
  const hh = households?.[0];
  if (!hh || !(await verifySecret(passcode, hh.passcode_hash))) {
    return { error: "That passcode doesn't match. Try again." };
  }

  const token = newDeviceToken();
  await db.from("devices").insert({
    household_id: hh.id,
    device_token_hash: hashDeviceToken(token),
    unlock_minutes: shared ? 60 : 60 * 24 * 7,
    counter_mode: shared,
  });
  await setDeviceCookie(token);
  redirect("/airlock");
}

export async function setTheme(theme: "bridge" | "dayshift" | "system") {
  // Theme is a per-device setting.
  (await cookies()).set("wp_theme", theme, { path: "/", maxAge: 60 * 60 * 24 * 400, sameSite: "lax" });
}
