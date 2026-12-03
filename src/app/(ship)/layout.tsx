import { redirect } from "next/navigation";
import { isConfigured } from "@/lib/env";
import { currentDevice, currentSession } from "@/lib/session";
import { supabaseAs } from "@/lib/supabase";
import type { CrewMember } from "@/lib/crew";
import { NotConfigured } from "@/components/NotConfigured";
import { Sidebar } from "@/components/shell/Sidebar";
import { TabBar } from "@/components/shell/TabBar";
import { QuickAdd } from "@/components/shell/QuickAdd";
import { MemberProvider } from "@/components/shell/MemberContext";
import { CounterGuard } from "@/components/counter/CounterGuard";
import styles from "@/components/shell/shell.module.css";

export const dynamic = "force-dynamic";

export default async function ShipLayout({ children }: { children: React.ReactNode }) {
  if (!isConfigured()) return <NotConfigured />;
  const [session, device] = await Promise.all([currentSession(), currentDevice()]);
  if (!session) redirect(device?.counter_mode ? "/bridge" : "/airlock");

  // Read through RLS as this crew member: proves the session token works.
  const { data: member } = await supabaseAs(session.token)
    .from("crew_members")
    .select("id, name, role, is_captain, crew_color")
    .eq("id", session.memberId)
    .maybeSingle();
  if (!member) redirect("/airlock");

  return (
    <MemberProvider member={member as CrewMember}>
      <div className={styles.shell}>
        <Sidebar />
        <div className={styles.main}>{children}</div>
        <TabBar />
        <QuickAdd />
        {device?.counter_mode && <CounterGuard />}
      </div>
    </MemberProvider>
  );
}
