import { currentSession } from "@/lib/session";
import { supabaseAs } from "@/lib/supabase";
import { SectionPage } from "@/components/SectionPage";
import { loadGalley } from "@/app/actions/galley";
import { serverWindow } from "@/lib/serverWindow";
import type { CrewMember } from "@/lib/crew";
import { GalleyDeck } from "./GalleyDeck";

export const dynamic = "force-dynamic";

export default async function GalleyPage() {
  const session = (await currentSession())!;
  const { from, to } = serverWindow(-14, 21);
  const [data, crew] = await Promise.all([
    loadGalley(from, to),
    supabaseAs(session.token).from("crew_members").select("id, name, role, is_captain, crew_color").order("created_at"),
  ]);
  return (
    <SectionPage href="/galley">
      <GalleyDeck initial={data} crew={(crew.data ?? []) as CrewMember[]} />
    </SectionPage>
  );
}
