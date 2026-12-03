import { redirect } from "next/navigation";
import { isConfigured } from "@/lib/env";
import { currentDevice } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase";
import { NotConfigured } from "@/components/NotConfigured";
import type { CrewMember } from "@/lib/crew";
import { Airlock } from "./Airlock";

export const dynamic = "force-dynamic";

export default async function AirlockPage({ searchParams }: { searchParams: Promise<{ member?: string }> }) {
  const { member } = await searchParams;
  if (!isConfigured()) return <NotConfigured />;
  const device = await currentDevice();
  if (!device) redirect("/setup");

  const { data } = await supabaseAdmin()
    .from("crew_members")
    .select("id, name, role, is_captain, crew_color")
    .eq("household_id", device.household_id)
    .order("is_captain", { ascending: false })
    .order("created_at");

  return <Airlock crew={(data ?? []) as CrewMember[]} initialMemberId={member} counter={device.counter_mode} />;
}
