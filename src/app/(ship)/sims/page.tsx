import { currentSession } from "@/lib/session";
import { supabaseAs } from "@/lib/supabase";
import { SectionPage } from "@/components/SectionPage";
import { loadSims } from "@/app/actions/sims";
import { serverWindow } from "@/lib/serverWindow";
import { totalXp } from "@/lib/xp";
import { SimDeck } from "./SimDeck";

export const dynamic = "force-dynamic";

export default async function SimsPage() {
  const session = (await currentSession())!;
  // 90 days back for the streak; a few weeks ahead for planning.
  const { from, to } = serverWindow(-90, 28);
  const [data, xp] = await Promise.all([loadSims(from, to), totalXp(supabaseAs(session.token), session.memberId)]);
  return (
    <SectionPage href="/sims">
      <SimDeck initial={data} xp={xp} />
    </SectionPage>
  );
}
