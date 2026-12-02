import { redirect } from "next/navigation";
import { isConfigured } from "@/lib/env";
import { currentDevice } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase";
import { NotConfigured } from "@/components/NotConfigured";
import { SetupForm } from "./SetupForm";
import styles from "./setup.module.css";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if (!isConfigured()) return <NotConfigured />;
  if (await currentDevice()) redirect("/airlock");
  const { count } = await supabaseAdmin().from("households").select("id", { count: "exact", head: true });

  return (
    <main className={styles.page}>
      <header className={styles.head}>
        <p className="t-label">{count ? "Join household" : "First launch"}</p>
        <h1 className="t-hero">Waypoint</h1>
        <p className="t-small">
          {count
            ? "Enter the household passcode to bring this device aboard."
            : "Set up the household, then the Captain's profile. Two minutes, tops."}
        </p>
      </header>
      <SetupForm mode={count ? "join" : "create"} />
    </main>
  );
}
