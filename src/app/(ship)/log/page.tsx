import { currentSession } from "@/lib/session";
import { supabaseAs } from "@/lib/supabase";
import { SectionPage } from "@/components/SectionPage";
import { loadAgenda } from "@/app/actions/agenda";
import { toCrewMap } from "@/lib/crewMap";
import { serverWindow } from "@/lib/serverWindow";
import type { ListItem } from "@/lib/supply";
import { loadOpenDuties } from "@/app/actions/duties";
import { LogDeck } from "./LogDeck";

export const dynamic = "force-dynamic";

export default async function LogPage() {
  const session = (await currentSession())!;
  const db = supabaseAs(session.token);
  const { from, to } = serverWindow(-8, 14);
  const [agenda, crew, supply, xp, open] = await Promise.all([
    loadAgenda(from, to),
    db.from("crew_members").select("id, name, crew_color").order("created_at"),
    db
      .from("list_items")
      .select("id, name, checked, checked_at, created_at, created_by")
      .eq("list", "supply")
      .eq("checked", false)
      .order("created_at", { ascending: false }),
    db.from("duty_logs").select("xp").eq("member_id", session.memberId),
    loadOpenDuties(),
  ]);
  const totalXp = (xp.data ?? []).reduce((sum, r) => sum + (r.xp ?? 0), 0);
  return (
    <SectionPage href="/log">
      <LogDeck
        initial={{ from, to, items: agenda.items }}
        crew={toCrewMap(crew.data)}
        supply={(supply.data ?? []) as ListItem[]}
        xp={totalXp}
        openDuties={open.duties}
      />
    </SectionPage>
  );
}
