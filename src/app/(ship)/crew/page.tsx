import { currentSession } from "@/lib/session";
import { supabaseAs } from "@/lib/supabase";
import { SectionPage } from "@/components/SectionPage";
import type { CrewMember } from "@/lib/crew";
import { CrewRoster } from "./CrewRoster";

export const dynamic = "force-dynamic";

export default async function CrewPage() {
  const session = (await currentSession())!;
  const { data } = await supabaseAs(session.token)
    .from("crew_members")
    .select("id, name, role, is_captain, crew_color")
    .order("created_at");
  return (
    <SectionPage href="/crew">
      <CrewRoster crew={(data ?? []) as CrewMember[]} />
    </SectionPage>
  );
}
