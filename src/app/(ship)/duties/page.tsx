import { currentSession } from "@/lib/session";
import { supabaseAs } from "@/lib/supabase";
import { SectionPage } from "@/components/SectionPage";
import { loadRoster } from "@/app/actions/duties";
import { toCrewMap } from "@/lib/crewMap";
import { DutyRoster } from "./DutyRoster";

export const dynamic = "force-dynamic";

export default async function DutiesPage() {
  const session = (await currentSession())!;
  const [roster, crew] = await Promise.all([
    loadRoster(),
    supabaseAs(session.token).from("crew_members").select("id, name, crew_color").order("created_at"),
  ]);
  return (
    <SectionPage href="/duties">
      <DutyRoster initial={roster} crew={toCrewMap(crew.data)} />
    </SectionPage>
  );
}
