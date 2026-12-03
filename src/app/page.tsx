import { redirect } from "next/navigation";
import { isConfigured } from "@/lib/env";
import { currentDevice, currentSession } from "@/lib/session";
import { NotConfigured } from "@/components/NotConfigured";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (!isConfigured()) return <NotConfigured />;
  const device = await currentDevice();
  if (!device) redirect("/setup");
  if (!(await currentSession())) redirect(device.counter_mode ? "/bridge" : "/airlock");
  redirect("/log");
}
