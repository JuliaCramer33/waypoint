"use server";

import { revalidatePath } from "next/cache";
import { requireActor, requireSession, signSupabaseToken } from "@/lib/session";
import { supabaseAs } from "@/lib/supabase";
import type { ListItem } from "@/lib/supply";

const SAVE_ERROR = "Couldn't save. Check your connection and try again.";

export type AddResult =
  | { ok: true; item: ListItem; existed: boolean }
  | { ok: false; error: string };

export async function addSupplyItem(name: string): Promise<AddResult> {
  const clean = name.replace(/\s+/g, " ").trim();
  if (!clean) return { ok: false, error: "Type something to add." };
  if (clean.length > 120) return { ok: false, error: "That's a long one. Keep it under 120 characters." };
  try {
    const s = await requireActor();
    const { data, error } = await supabaseAs(s.token).rpc("wp_add_list_item", { item_name: clean });
    if (error || !data) return { ok: false, error: SAVE_ERROR };
    revalidatePath("/supply");
    revalidatePath("/log");
    return { ok: true, item: data.item as ListItem, existed: Boolean(data.existed) };
  } catch {
    return { ok: false, error: SAVE_ERROR };
  }
}

export async function setItemChecked(id: string, checked: boolean): Promise<{ ok: boolean }> {
  try {
    const s = await requireActor();
    const { error } = await supabaseAs(s.token)
      .from("list_items")
      .update({ checked, checked_at: checked ? new Date().toISOString() : null })
      .eq("id", id);
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}

export async function clearChecked(): Promise<{ ok: boolean; count: number }> {
  try {
    const s = await requireActor();
    const { data, error } = await supabaseAs(s.token)
      .from("list_items")
      .delete()
      .eq("list", "supply")
      .eq("checked", true)
      .select("id");
    return { ok: !error, count: data?.length ?? 0 };
  } catch {
    return { ok: false, count: 0 };
  }
}

/** Short-lived token so the browser can subscribe to live changes. RLS still applies. */
export async function realtimeToken(): Promise<{ token: string; householdId: string } | null> {
  try {
    const s = await requireActorWithRole();
    // Never outlive the PIN session itself.
    const secondsLeft = s.exp - Math.floor(Date.now() / 1000);
    const ttl = Math.max(60, Math.min(60 * 60, secondsLeft));
    const token = s.memberId
      ? await signSupabaseToken(s.householdId, { id: s.memberId, role: s.memberRole }, ttl)
      : await signSupabaseToken(s.householdId, null, ttl);
    return { token, householdId: s.householdId };
  } catch {
    return null;
  }
}

async function requireActorWithRole() {
  const a = await requireActor();
  if (!a.memberId) return { ...a, memberId: null, memberRole: "adult" as const };
  const s = await requireSession();
  return { ...a, memberId: s.memberId, memberRole: s.memberRole };
}
