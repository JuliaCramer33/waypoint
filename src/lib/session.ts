import "server-only";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { env } from "./env";
import { hashDeviceToken } from "./hash";
import { supabaseAdmin } from "./supabase";

export const DEVICE_COOKIE = "wp_device";
export const SESSION_COOKIE = "wp_session";

export type Device = {
  id: string;
  household_id: string;
  unlock_minutes: number;
  counter_mode: boolean;
};

export type Session = {
  householdId: string;
  memberId: string;
  memberRole: "adult" | "kid";
  exp: number;
};

const secret = () => new TextEncoder().encode(env.jwtSecret());

/** The device this browser belongs to, or null before household setup. */
export async function currentDevice(): Promise<Device | null> {
  const token = (await cookies()).get(DEVICE_COOKIE)?.value;
  if (!token) return null;
  const { data } = await supabaseAdmin()
    .from("devices")
    .select("id, household_id, unlock_minutes, counter_mode")
    .eq("device_token_hash", hashDeviceToken(token))
    .maybeSingle();
  return data ?? null;
}

/**
 * Sign a token Supabase accepts as an "authenticated" user. RLS policies read
 * household_id / member_id / member_role from it. memberId null = household only.
 */
export async function signSupabaseToken(
  householdId: string,
  member: { id: string; role: "adult" | "kid" } | null,
  expiresInSeconds: number
): Promise<string> {
  return new SignJWT({
    role: "authenticated",
    household_id: householdId,
    member_id: member?.id ?? "",
    member_role: member?.role ?? "",
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(member?.id ?? householdId)
    .setAudience("authenticated")
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + expiresInSeconds)
    .sign(secret());
}

/** The unlocked crew member on this device, or null if the Airlock is shut. */
export async function currentSession(): Promise<(Session & { token: string }) | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { audience: "authenticated" });
    if (!payload.member_id || !payload.household_id) return null;
    return {
      householdId: String(payload.household_id),
      memberId: String(payload.member_id),
      memberRole: payload.member_role === "kid" ? "kid" : "adult",
      exp: payload.exp ?? 0,
      token,
    };
  } catch {
    return null;
  }
}

/** For server actions: the session or a thrown error the caller turns into a message. */
export async function requireSession() {
  const s = await currentSession();
  if (!s) throw new Error("locked");
  return s;
}

const baseCookie = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

export async function setDeviceCookie(token: string) {
  (await cookies()).set(DEVICE_COOKIE, token, { ...baseCookie, maxAge: 60 * 60 * 24 * 400 });
}

export async function setSessionCookie(token: string, maxAgeSeconds: number) {
  (await cookies()).set(SESSION_COOKIE, token, { ...baseCookie, maxAge: maxAgeSeconds });
}

export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export type Actor = {
  token: string;
  householdId: string;
  memberId: string | null; // null = the counter's shared Bridge, no PIN
  exp: number;
};

/**
 * Who is acting: the unlocked crew member, or, on a counter-mode device with no
 * PIN session, the household itself. The household token can only reach shared
 * data (RLS: personal rows need a member_id).
 */
export async function currentActor(): Promise<Actor | null> {
  const s = await currentSession();
  if (s) return { token: s.token, householdId: s.householdId, memberId: s.memberId, exp: s.exp };
  const d = await currentDevice();
  if (!d?.counter_mode) return null;
  const exp = Math.floor(Date.now() / 1000) + 60 * 60;
  return { token: await signSupabaseToken(d.household_id, null, 60 * 60), householdId: d.household_id, memberId: null, exp };
}

export async function requireActor(): Promise<Actor> {
  const a = await currentActor();
  if (!a) throw new Error("locked");
  return a;
}
