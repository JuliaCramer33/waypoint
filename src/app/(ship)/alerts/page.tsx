import { currentSession } from "@/lib/session";
import { supabaseAs } from "@/lib/supabase";
import { SectionPage } from "@/components/SectionPage";
import { loadAlerts } from "@/app/actions/alerts";
import { toCrewMap } from "@/lib/crewMap";
import { AlertsBoard } from "./AlertsBoard";
import { Notifications } from "./Notifications";

export const dynamic = "force-dynamic";

export default async function AlertsPage() {
  const session = (await currentSession())!;
  const [alerts, crew] = await Promise.all([
    loadAlerts(),
    supabaseAs(session.token).from("crew_members").select("id, name, crew_color").order("created_at"),
  ]);
  return (
    <SectionPage href="/alerts">
      <div style={{ display: "grid", gap: "var(--space-6)" }}>
        <Notifications />
        <AlertsBoard initial={alerts.alerts} crew={toCrewMap(crew.data)} />
      </div>
    </SectionPage>
  );
}
