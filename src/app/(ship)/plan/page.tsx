import { currentSession } from "@/lib/session";
import { supabaseAs } from "@/lib/supabase";
import { SectionPage } from "@/components/SectionPage";
import { FlightPlan } from "@/components/agenda/FlightPlan";
import { loadAgenda } from "@/app/actions/agenda";
import { toCrewMap } from "@/lib/crewMap";
import { serverWindow } from "@/lib/serverWindow";

export const dynamic = "force-dynamic";

export default async function PlanPage() {
  const session = (await currentSession())!;
  const { from, to } = serverWindow(-10, 45);
  const [agenda, crew] = await Promise.all([
    loadAgenda(from, to),
    supabaseAs(session.token).from("crew_members").select("id, name, crew_color").order("created_at"),
  ]);
  return (
    <SectionPage href="/plan">
      <FlightPlan initial={{ from, to, items: agenda.items }} crew={toCrewMap(crew.data)} />
    </SectionPage>
  );
}
