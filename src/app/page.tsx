import { redirect } from "next/navigation";
import { isConfigured } from "@/lib/env";
import { currentDevice, currentSession } from "@/lib/session";
import { NotConfigured } from "@/components/NotConfigured";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (!isConfigured()) return <NotConfigured />;
  if (!(await currentDevice())) redirect("/setup");
  if (!(await currentSession())) redirect("/airlock");
  redirect("/log");
}
