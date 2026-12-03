"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase";
import { hashSecret } from "@/lib/hash";
import { isCrewColor, isPin } from "@/lib/crew";

export type CrewFormState = { error?: string; added?: string };

/**
 * A grown-up adds someone to the crew. Crew rows are written with the service
 * key (the browser's token can't touch them), so the role check happens here.
 */
export async function addCrewMember(_prev: CrewFormState, form: FormData): Promise<CrewFormState> {
  const name = String(form.get("name") ?? "").replace(/\s+/g, " ").trim();
  const role = form.get("role");
  const color = form.get("color");
  const pin = form.get("pin");
  const pinConfirm = form.get("pinConfirm");

  if (!name || name.length > 40) return { error: "Add a name (up to 40 characters)." };
  if (role !== "adult" && role !== "kid") return { error: "Pick grown-up or kid." };
  if (!isCrewColor(color)) return { error: "Pick a crew color." };
  if (!isPin(pin)) return { error: "The PIN is 4 digits." };
  if (pin !== pinConfirm) return { error: "The PINs don't match." };

  try {
    const s = await requireSession();
    if (s.memberRole !== "adult") return { error: "Only grown-ups can add crew." };
    const db = supabaseAdmin();
    const { data: existing } = await db.from("crew_members").select("name").eq("household_id", s.householdId);
    if ((existing ?? []).some((m) => m.name.toLowerCase() === name.toLowerCase()))
      return { error: `${name} is already on the crew.` };
    if ((existing ?? []).length >= 12) return { error: "That's a full ship. The crew tops out at 12." };
    const { error } = await db.from("crew_members").insert({
      household_id: s.householdId,
      name,
      role,
      is_captain: false,
      crew_color: color,
      pin_hash: await hashSecret(pin),
    });
    if (error) return { error: "Couldn't save. Check your connection and try again." };
    revalidatePath("/", "layout");
    return { added: name };
  } catch {
    return { error: "Couldn't save. Check your connection and try again." };
  }
}
