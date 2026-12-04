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
import { dutyItems, type Duty, type DutyLog } from "@/lib/duties";
import { DutyRoster } from "@/app/(ship)/duties/DutyRoster";
import { SimDeck } from "@/app/(ship)/sims/SimDeck";
import { STARTER_SIMS, type Sim } from "@/lib/sims";
import { AlertsBoard } from "@/app/(ship)/alerts/AlertsBoard";
import { Notifications } from "@/app/(ship)/alerts/Notifications";
import { CrewRoster } from "@/app/(ship)/crew/CrewRoster";
import { GalleyDeck } from "@/app/(ship)/galley/GalleyDeck";
import { STARTER_MEALS, type Meal } from "@/lib/galley";
import { RationsDeck } from "@/app/(ship)/rations/RationsDeck";
import { STARTER_FOODS, type Entry, type Food } from "@/lib/rations";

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
  const base = { notes: null, subject: null, done_at: null, created_by: "a", created_at: at(-2, 9), repeat_days: [] as number[], xp: 0, due_on: null as string | null };
  const duties: Duty[] = [
    { ...base, id: "d1", kind: "todo", title: "Take the TV to electronics recycling", assignee_id: "b", due_on: addDays(today, 22) },
    { ...base, id: "d2", kind: "homework", title: "Worksheet page 42", subject: "Math", assignee_id: "c", due_on: addDays(today, 1) },
    { ...base, id: "d3", kind: "homework", title: "Read chapter 3", subject: "Reading", assignee_id: "c", due_on: addDays(today, -1) },
    { ...base, id: "d4", kind: "chore", title: "Feed the cat", assignee_id: "c", xp: 10 },
    { ...base, id: "d5", kind: "chore", title: "Empty the dishwasher", assignee_id: "c", xp: 15, repeat_days: [2, 4] },
    { ...base, id: "d6", kind: "todo", title: "Renew car registration", assignee_id: "a", due_on: today },
    { ...base, id: "d7", kind: "todo", title: "Buy a birthday gift for Nana", assignee_id: null },
    { ...base, id: "d8", kind: "chore", title: "Take out the trash", assignee_id: null, xp: 10, repeat_days: [0, 3] },
  ];
  const logs: DutyLog[] = [{ duty_id: "d4", on_date: today, member_id: "c", xp: 10 }];
  items.push(...dutyItems(duties, logs, addDays(today, -40), addDays(today, 60)));
  const t = (min: number) => new Date(Date.now() - min * 60000).toISOString();
  const supply: ListItem[] = [
    { id: "1", name: "Milk", checked: false, checked_at: null, created_at: t(2), created_by: "a" },
    { id: "2", name: "Goldfish crackers", checked: false, checked_at: null, created_at: t(30), created_by: "c" },
    { id: "3", name: "Coffee", checked: false, checked_at: null, created_at: t(90), created_by: "b" },
  ];
  const initial = { from: addDays(today, -40), to: addDays(today, 60), items };
  const bank: Sim[] = structuredClone(STARTER_SIMS).map((x, i) => ({ ...x, id: `s${i}`, created_by: "a" }));
  bank[0].moves[0].video = "https://example.com/video";
  const meals: Meal[] = structuredClone(STARTER_MEALS).map((m, i) => ({ ...m, id: `m${i}` }));
  const galley = {
    ok: true,
    meals,
    dinners: [
      { id: "g1", date: today, recipe_id: "m12", free_text: null, cook_id: "b", mood: "busy" as const },
      { id: "g2", date: addDays(today, 1), recipe_id: "m4", free_text: null, cook_id: "b", mood: null },
      { id: "g3", date: addDays(today, 2), recipe_id: null, free_text: "Takeout", cook_id: "b", mood: null },
    ],
    votes: [
      { recipe_id: "m4", member_id: "c", vote: 0 as const, note: "make her a taco" },
      { recipe_id: "m14", member_id: "c", vote: -1 as const },
      { recipe_id: "m1", member_id: "c", vote: 1 as const },
    ],
    events: [{ starts_at: at(3, 17, 30), all_day: false }],
  };
  const simData = {
    ok: true,
    sims: bank,
    plan: [
      { date: addDays(today, -3), sim_id: "s0", is_rest: false },
      { date: addDays(today, -2), sim_id: "s2", is_rest: false },
      { date: addDays(today, -1), sim_id: null, is_rest: true },
      { date: today, sim_id: "s1", is_rest: false },
      { date: addDays(today, 1), sim_id: "s4", is_rest: false },
      { date: addDays(today, 3), sim_id: "s3", is_rest: false },
    ],
    logs: [
      { sim_id: "s0", on_date: addDays(today, -3), xp_awarded: 40 },
      { sim_id: "s5", on_date: addDays(today, -4), xp_awarded: 20 },
      { sim_id: "s6", on_date: addDays(today, -5), xp_awarded: 20 },
    ],
  };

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
    <MemberProvider member={view === "kid" || view === "galley-kid" ? crew[2] : crew[0]}>
      <div className={shell.main}>
        {view === "rations" || view === "rations-empty" || view === "rations-bento" ? (
          <SectionPage href="/rations">
            <RationsDeck initial={rationsData(view, today)} />
          </SectionPage>
        ) : view === "alerts" ? (
          <SectionPage href="/alerts">
            <div style={{ display: "grid", gap: "var(--space-6)" }}>
              <Notifications />
              <AlertsBoard
                live={false}
                crew={crewMap}
                initial={[
                  { id: "x1", title: "Refill prescription", owner_id: "a", due_at: at(-1, 10), repeat_rule: null, push: true, done_at: null, dinner_id: null, created_by: "a" },
                  { id: "x2", title: "Trash and recycling out", owner_id: null, due_at: at(0, 19), repeat_rule: "FREQ=WEEKLY;BYDAY=TH", push: true, done_at: null, dinner_id: null, created_by: "a" },
                  { id: "x3", title: "Thaw the chicken for tomorrow's Crockpot salsa chicken (Mike is cooking)", owner_id: null, due_at: at(1, 19), repeat_rule: null, push: true, done_at: null, dinner_id: "g1", created_by: "a" },
                  { id: "x4", title: "Call the dentist back", owner_id: "a", due_at: null, repeat_rule: null, push: false, done_at: null, dinner_id: null, created_by: "a" },
                  { id: "x5", title: "Vitamins", owner_id: "a", due_at: at(2, 8), repeat_rule: "FREQ=DAILY", push: true, done_at: null, dinner_id: null, created_by: "a" },
                ]}
              />
            </div>
          </SectionPage>
        ) : view === "crew" ? (
          <SectionPage href="/crew">
            <CrewRoster crew={crew} />
          </SectionPage>
        ) : view === "galley" || view === "galley-kid" || view === "galley-empty" ? (
          <SectionPage href="/galley">
            <GalleyDeck initial={view === "galley-empty" ? { ok: true, meals: [], dinners: [], votes: [], events: [] } : galley} crew={crew} live={false} />
          </SectionPage>
        ) : view === "sims" || view === "sims-empty" ? (
          <SectionPage href="/sims">
            <SimDeck initial={view === "sims" ? simData : { ok: true, sims: [], plan: [], logs: [] }} xp={view === "sims" ? 515 : 0} />
          </SectionPage>
        ) : view === "duties" ? (
          <SectionPage href="/duties">
            <DutyRoster initial={{ ok: true, duties, logs }} crew={crewMap} live={false} />
          </SectionPage>
        ) : view === "plan" ? (
          <SectionPage href="/plan">
            <FlightPlan initial={initial} crew={crewMap} live={false} />
          </SectionPage>
        ) : (
          <SectionPage href="/log">
            <LogDeck initial={initial} crew={crewMap} supply={supply} xp={view === "kid" ? 420 : 0}
              openDuties={duties
                .filter((d) => d.kind !== "chore" && !d.done_at && (d.assignee_id === null || d.assignee_id === (view === "kid" ? "c" : "a")))
                .sort((x, y) => (x.due_on ?? "9999").localeCompare(y.due_on ?? "9999"))}
              live={false}
            />
          </SectionPage>
        )}
      </div>
    </MemberProvider>
  );
}

function rationsData(view: string, today: Ymd) {
  const foods: Food[] = STARTER_FOODS.map((f, i) => ({ ...f, id: `f${i}`, favorite: i % 9 === 0 }));
  if (view === "rations-empty") return { ok: true, foods: [], entries: [], goals: { protein_goal: 95, fiber_goal: 25, water_goal: 8, bento_days: false } };
  const find = (n: string) => foods.find((f) => f.name === n)!;
  let k = 0;
  const e = (date: Ymd, slot: Entry["slot"], name: string, logged = true): Entry => {
    const f = name === "Water" ? null : find(name);
    return { id: `e${k++}`, date, slot, name, food_id: f?.id ?? null, protein: f?.protein ?? 0, fiber: f?.fiber ?? 0, logged, logged_at: null };
  };
  const entries: Entry[] = [
    e(today, "drink", "Protein coffee"),
    e(today, "breakfast", "Oatmeal + chia & berries"),
    e(today, "morning", "String cheese"),
    e(today, "water", "Water"),
    e(today, "water", "Water"),
    e(today, "water", "Water"),
    ...(view === "rations-bento"
      ? [e(today, "bento", "Turkey roll-ups"), e(today, "bento", "Snap peas", false), e(today, "bento", "Pistachios", false), e(today, "bento", "Hummus"), e(today, "bento", "Dark chocolate", false)]
      : [e(today, "lunch", "Turkey sandwich on whole grain")]),
    ...[1, 2, 3, 4, 5, 6].flatMap((d) => {
      const day = addDays(today, -d);
      return [e(day, "drink", "Fairlife milk"), e(day, "breakfast", d % 2 ? "Hearty oatmeal with Fairlife" : "Greek yogurt bowl"), e(day, "lunch", "Rotisserie chicken + bagged salad"), ...(d % 3 ? [e(day, "afternoon", "Tuna packet"), e(day, "afternoon", "Pear")] : [])];
    }),
  ];
  return { ok: true, foods, entries, goals: { protein_goal: 95, fiber_goal: 25, water_goal: 8, bento_days: view === "rations-bento" } };
}
