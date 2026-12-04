import { SectionPage } from "@/components/SectionPage";
import { loadRations } from "@/app/actions/rations";
import { serverWindow } from "@/lib/serverWindow";
import { RationsDeck } from "./RationsDeck";

export const dynamic = "force-dynamic";

export default async function RationsPage() {
  const { from, to } = serverWindow(-8, 2);
  const data = await loadRations(from, to);
  return (
    <SectionPage href="/rations">
      <RationsDeck initial={data} />
    </SectionPage>
  );
}
