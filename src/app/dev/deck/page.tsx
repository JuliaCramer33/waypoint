import { notFound } from "next/navigation";
import { addDays, type Ymd } from "@/lib/dates";
import type { AgendaItem, CrewMap } from "@/lib/agenda";
import type { CrewMember } from "@/lib/crew";
import type { ListItem } from "@/lib/supply";
import { MemberProvider } from "@/components/shell/MemberContext";
import { SectionPage } from "@/components/SectionPage";
import { FlightPlan } from "@/components/agenda/FlightPlan";
import { LogDeck } from "@/app/(ship)/log/LogDeck";
import { Bridge } from "@/app/bridge/Bridge";
import shell from "@/components/shell/shell.module.css";

// Development-only preview of the calendar, home and counter screens with sample data.
export default async function DevDeck({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { view = "log" } = await searchParams;

  const today: Ymd = new Date().toISOString().slice(0, 10);
  const at = (day: number, h: number, m = 0) => {
    const d = new Date(`${addDays(today, day)}T00:00:00`);
    d.setHours(h, m);
    return d.toISOString();
  };
  const crew: CrewMember[] = [
    { id: "a", name: "Julia", role: "adult", is_captain: true, crew_color: "violet" },
    { id: "b", name: "Mike", role: "adult", is_captain: false, crew_color: "green" },
    { id: "c", name: "Eliza", role: "kid", is_captain: false, crew_color: "gold" },
  ];
  const crewMap: CrewMap = Object.fromEntries(crew.map((m) => [m.id, { name: m.name, color: m.crew_color }]));
  const items: AgendaItem[] = [
    { id: "event:1", kind: "event", title: "Dentist", at: at(0, 9, 30), allDay: false, ownerId: "a" },
    { id: "event:2", kind: "event", title: "Soccer practice", at: at(0, 16), allDay: false, ownerId: "c" },
    { id: "dinner:1", kind: "dinner", title: "Dinner: Tacos", date: today, allDay: true, ownerId: "b" },
    { id: "alert:1", kind: "alert", title: "Return library books", at: at(0, 15), allDay: false, ownerId: null },
    { id: "alert:2", kind: "alert", title: "Refill prescription", at: at(-1, 10), allDay: false, ownerId: "a" },
    { id: "sim:1", kind: "sim", title: "Upper body + core · 35 min", date: today, allDay: true, ownerId: "a" },
    { id: "event:3", kind: "event", title: "Team offsite", at: at(1, 8), allDay: false, ownerId: "b" },
    { id: "dinner:2", kind: "dinner", title: "Dinner: Sheet-pan chicken", date: addDays(today, 1), allDay: true, ownerId: "a" },
    { id: "event:4", kind: "event", title: "School picture day", date: addDays(today, 2), allDay: true, ownerId: "c" },
    { id: "event:5", kind: "event", title: "Grandma visits", date: addDays(today, 4), allDay: true, ownerId: null },
    { id: "event:6", kind: "event", title: "Piano recital", at: at(9, 18, 30), allDay: false, ownerId: "c" },
  ];
  const t = (min: number) => new Date(Date.now() - min * 60000).toISOString();
  const supply: ListItem[] = [
    { id: "1", name: "Milk", checked: false, checked_at: null, created_at: t(2), created_by: "a" },
    { id: "2", name: "Goldfish crackers", checked: false, checked_at: null, created_at: t(30), created_by: "c" },
    { id: "3", name: "Coffee", checked: false, checked_at: null, created_at: t(90), created_by: "b" },
  ];
  const initial = { from: addDays(today, -40), to: addDays(today, 60), items };

  if (view === "bridge")
    return (
      <Bridge
        householdName="The Cramers"
        crew={crew}
        crewMap={crewMap}
        initial={initial}
        supply={supply}
        usual={[{ name: "Eggs", times_added: 9 }, { name: "Bread", times_added: 6 }]}
        live={false}
      />
    );

  return (
    <MemberProvider member={crew[0]}>
      <div className={shell.main}>
        {view === "plan" ? (
          <SectionPage href="/plan">
            <FlightPlan initial={initial} crew={crewMap} live={false} />
          </SectionPage>
        ) : (
          <SectionPage href="/log">
            <LogDeck initial={initial} crew={crewMap} supply={supply} live={false} />
          </SectionPage>
        )}
      </div>
    </MemberProvider>
  );
}
