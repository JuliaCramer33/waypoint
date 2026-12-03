import { currentSession } from "@/lib/session";
import { supabaseAs } from "@/lib/supabase";
import { SectionPage } from "@/components/SectionPage";
import type { ListItem, UsualItem } from "@/lib/supply";
import type { CrewColor } from "@/lib/crew";
import { SupplyRun } from "./SupplyRun";

export const dynamic = "force-dynamic";

export default async function SupplyPage() {
  // The ship layout already sent anyone without a session to the Airlock.
  const session = (await currentSession())!;
  const db = supabaseAs(session.token);

  const [items, usual, crew] = await Promise.all([
    db
      .from("list_items")
      .select("id, name, checked, checked_at, created_at, created_by, store, section, note")
      .eq("list", "supply")
      .order("created_at", { ascending: false }),
    db.from("usual_items").select("name, times_added").order("times_added", { ascending: false }).limit(40),
    db.from("crew_members").select("id, name, crew_color"),
  ]);

  const crewById: Record<string, { name: string; color: CrewColor }> = {};
  for (const m of crew.data ?? []) crewById[m.id] = { name: m.name, color: m.crew_color };

  return (
    <SectionPage href="/supply">
      <SupplyRun
        initialItems={(items.data ?? []) as ListItem[]}
        initialUsual={(usual.data ?? []) as UsualItem[]}
        crew={crewById}
        loadError={Boolean(items.error)}
      />
    </SectionPage>
  );
}
