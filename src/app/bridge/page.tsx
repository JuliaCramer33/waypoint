import { redirect } from "next/navigation";
import { isConfigured } from "@/lib/env";
import { currentDevice, signSupabaseToken } from "@/lib/session";
import { supabaseAs } from "@/lib/supabase";
import { NotConfigured } from "@/components/NotConfigured";
import { loadAgenda } from "@/app/actions/agenda";
import { toCrewMap } from "@/lib/crewMap";
import { serverWindow } from "@/lib/serverWindow";
import type { CrewMember } from "@/lib/crew";
import type { ListItem, UsualItem } from "@/lib/supply";
import { Bridge } from "./Bridge";

export const dynamic = "force-dynamic";

/**
 * The counter tablet's shared home. No PIN: it always reads with a
 * household-only token, so RLS keeps personal rows (sims, Rations, private
 * reminders) off this screen even if someone left their session open.
 */
export default async function BridgePage() {
  if (!isConfigured()) return <NotConfigured />;
  const device = await currentDevice();
  if (!device) redirect("/setup");
  if (!device.counter_mode) redirect("/");

  const db = supabaseAs(await signSupabaseToken(device.household_id, null, 300));
  const { from, to } = serverWindow(-8, 14);
  const [agenda, crew, household, items, usual] = await Promise.all([
    loadAgenda(from, to, "household"),
    db.from("crew_members").select("id, name, role, is_captain, crew_color").order("is_captain", { ascending: false }).order("created_at"),
    db.from("households").select("name").maybeSingle(),
    db
      .from("list_items")
      .select("id, name, checked, checked_at, created_at, created_by")
      .eq("list", "supply")
      .order("created_at", { ascending: false }),
    db.from("usual_items").select("name, times_added").order("times_added", { ascending: false }).limit(40),
  ]);

  const crewRows = (crew.data ?? []) as CrewMember[];
  return (
    <Bridge
      householdName={household.data?.name ?? "Waypoint"}
      crew={crewRows}
      crewMap={toCrewMap(crewRows)}
      initial={{ from, to, items: agenda.items }}
      supply={(items.data ?? []) as ListItem[]}
      usual={(usual.data ?? []) as UsualItem[]}
    />
  );
}
