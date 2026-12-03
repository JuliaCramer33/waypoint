"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { byDay, checkableBy, isOverdue, itemDay, type AgendaItem, type CrewMap } from "@/lib/agenda";
import { dayLabel, startOfWeek, timeLabel, todayYmd, addDays, type Ymd } from "@/lib/dates";
import { useAgenda } from "@/lib/useAgenda";
import { setItemDone } from "@/app/actions/agenda";
import type { ListItem } from "@/lib/supply";
import { WeekStrip } from "@/components/agenda/WeekStrip";
import { AgendaList } from "@/components/agenda/AgendaList";
import { SupplyPanel } from "@/components/SupplyPanel";
import panel from "@/components/panel.module.css";
import { useMember } from "@/components/shell/MemberContext";
import { loadOpenDuties } from "@/app/actions/duties";
import { dutyTitle, type Duty } from "@/lib/duties";
import { useLiveTable } from "@/lib/useLiveTable";
import { Greeting } from "./Greeting";

const NEXT_DUTIES = 5;

/**
 * Captain's Log on phones; the same panels reflow into the Command Deck on desktop.
 */
export function LogDeck({
  initial,
  crew,
  supply,
  xp: initialXp = 0,
  openDuties = [],
  live = true,
}: {
  initial: { from: Ymd; to: Ymd; items: AgendaItem[] };
  crew: CrewMap;
  supply: ListItem[];
  xp?: number;
  openDuties?: Duty[];
  live?: boolean;
}) {
  const agenda = useAgenda(initial, live);
  const me = useMember();
  const [xp, setXp] = useState(initialXp);
  const [cheer, setCheer] = useState<string | null>(null);
  useEffect(() => setXp(initialXp), [initialXp]);

  // Open to-dos and homework, whatever their due date. Refreshed when the roster changes anywhere.
  const [open, setOpen] = useState(openDuties);
  useEffect(() => setOpen(openDuties), [openDuties]);
  const refreshOpen = useCallback(async () => {
    const r = await loadOpenDuties();
    if (r.ok) setOpen(r.duties);
  }, []);
  useLiveTable("duties", refreshOpen, live);
  const [today, setToday] = useState<Ymd | null>(null);
  const [selected, setSelected] = useState<Ymd>(initial.from);
  const [weekStart, setWeekStart] = useState<Ymd>(initial.from);

  useEffect(() => {
    const t = todayYmd();
    setToday(t);
    setSelected(t);
    setWeekStart(startOfWeek(t));
  }, []);

  const { ensure } = agenda;
  useEffect(() => ensure(weekStart, addDays(weekStart, 6)), [ensure, weekStart]);

  const grouped = useMemo(() => byDay(agenda.items), [agenda.items]);
  const todays = today ? (grouped.get(today) ?? []) : [];
  const now = Date.now();

  // Today's reminders plus anything still open from earlier days.
  const alerts = today
    ? agenda.items.filter((i) => i.kind === "alert" && (itemDay(i) === today || isOverdue(i, today, now)))
    : [];
  // Today's chores (mine and the household's), then my next open to-dos and homework.
  const choresToday = today
    ? agenda.items.filter(
        (i) => i.kind === "duty" && i.repeat && itemDay(i) === today && (i.ownerId === me.id || i.ownerId === null)
      )
    : [];
  const nextDuties: AgendaItem[] = open.slice(0, NEXT_DUTIES).map((d) => ({
    id: `duty:${d.id}`,
    kind: "duty",
    title: dutyTitle(d),
    ...(d.due_on ? { date: d.due_on } : {}),
    allDay: true,
    ownerId: d.assignee_id,
    done: Boolean(d.done_at),
    note: d.due_on ? `Due ${today ? dayLabel(d.due_on, today) : d.due_on}` : "No date",
  }));
  const duties = [...choresToday, ...nextDuties];

  const dinner = todays.find((i) => i.kind === "dinner");
  const sim = todays.find((i) => i.kind === "sim");
  const next = agenda.items
    .filter((i) => i.at && !i.allDay && !i.done && Date.parse(i.at) > now)
    .sort((a, b) => a.at!.localeCompare(b.at!))[0];

  async function done(i: AgendaItem) {
    agenda.patch(i.id, { done: !i.done });
    const dutyId = i.id.startsWith("duty:") && !i.repeat ? i.id.slice(5) : null;
    if (dutyId) setOpen((cur) => cur.map((d) => (d.id === dutyId ? { ...d, done_at: i.done ? null : new Date().toISOString() } : d)));
    const res = await setItemDone(i.id, !i.done);
    if (!res.ok) {
      agenda.patch(i.id, { done: i.done });
      refreshOpen();
      setCheer("Couldn't save that. Try again.");
      return;
    }
    // XP goes to whoever the chore belongs to (or whoever did a household chore).
    if (i.xp && (i.ownerId === me.id || i.ownerId === null)) {
      setXp((x) => x + (i.done ? -i.xp! : i.xp!));
      setCheer(i.done ? null : `+${i.xp} XP. Nice work.`);
    } else if (!i.done) {
      setCheer(null);
    }
  }

  return (
    <>
      <Greeting onDeck={today ? todays.filter((i) => !i.done).length : null} xp={xp} />
      <div className={panel.deck}>
        <section className={`${panel.panel} ${panel.wide}`} aria-label="This week">
          <div className={panel.panelHead}>
            <h2 className="t-label">{today ? dayLabel(selected, today) : "This week"}</h2>
            <Link href="/plan">Flight Plan</Link>
          </div>
          <WeekStrip
            start={weekStart}
            selected={selected}
            onSelect={setSelected}
            onShift={(s) => {
              setWeekStart(s);
              setSelected(s <= (today ?? s) && (today ?? s) <= addDays(s, 6) ? today! : s);
            }}
            byDay={grouped}
            crew={crew}
          />
          <AgendaList items={grouped.get(selected) ?? []} crew={crew} onDone={done} canCheck={checkableBy(me)} emptyText="Nothing scheduled. Clear skies." />
        </section>

        <section className={panel.panel} aria-label="Duty Roster">
          <div className={panel.panelHead}>
            <h2 className="t-label">Duty Roster</h2>
            <Link href="/duties">All duties</Link>
          </div>
          <AgendaList items={duties} crew={crew} onDone={done} canCheck={checkableBy(me)} compact emptyText="Nothing on your list. Add one with the + button." />
          <p className="t-small" role="status" aria-live="polite">
            {cheer ?? " "}
          </p>
        </section>

        <section className={panel.panel} aria-label="Supply Run">
          <div className={panel.panelHead}>
            <h2 className="t-label">Supply Run</h2>
          </div>
          <SupplyPanel initialItems={supply} live={live} />
        </section>

        <section className={panel.panel} aria-label="Up next">
          <div className={panel.panelHead}>
            <h2 className="t-label">Up next</h2>
          </div>
          {next ? (
            <div className={panel.body}>
              <p className={panel.big}>{next.title}</p>
              <p className={panel.muted}>
                {dayLabel(itemDay(next), today ?? undefined)}, {timeLabel(next.at!)} · {next.ownerId ? (crew[next.ownerId]?.name ?? "Crew") : "Everyone"}
              </p>
            </div>
          ) : (
            <p className={panel.muted}>Nothing else scheduled.</p>
          )}
        </section>

        <section className={panel.panel} aria-label="Ship's Alerts">
          <div className={panel.panelHead}>
            <h2 className="t-label">Ship&apos;s Alerts</h2>
            <Link href="/alerts">All alerts</Link>
          </div>
          <AgendaList items={alerts} crew={crew} onDone={done} canCheck={checkableBy(me)} compact emptyText="No alerts today." />
        </section>

        <section className={panel.panel} aria-label="Tonight's dinner">
          <div className={panel.panelHead}>
            <h2 className="t-label">Tonight&apos;s dinner</h2>
            <Link href="/galley">Galley</Link>
          </div>
          {dinner ? (
            <div className={panel.body}>
              <p className={panel.big}>{dinner.title.replace(/^Dinner: /, "")}</p>
              <p className={panel.muted}>{dinner.ownerId ? `${crew[dinner.ownerId]?.name ?? "Crew"} is cooking` : "Cook not set"}</p>
            </div>
          ) : (
            <p className={panel.muted}>Nothing planned yet.</p>
          )}
        </section>

        <section className={panel.panel} aria-label="Today's sim">
          <div className={panel.panelHead}>
            <h2 className="t-label">Today&apos;s sim</h2>
            <Link href="/sims">{sim && !sim.done && sim.title !== "Rest day" ? "Start" : "Training Sims"}</Link>
          </div>
          {sim ? (
            <div className={panel.body}>
              <p className={panel.big}>{sim.title}</p>
              <p className={panel.muted}>{sim.done ? "Done. Nice flying." : sim.title === "Rest day" ? "Recovery counts too." : "Ready when you are."}</p>
            </div>
          ) : (
            <p className={panel.muted}>Nothing planned today.</p>
          )}
        </section>
      </div>
    </>
  );
}
