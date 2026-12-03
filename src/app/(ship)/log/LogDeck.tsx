"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { byDay, itemDay, type AgendaItem, type CrewMap } from "@/lib/agenda";
import { dayLabel, startOfWeek, timeLabel, todayYmd, addDays, type Ymd } from "@/lib/dates";
import { useAgenda } from "@/lib/useAgenda";
import { setAlertDone } from "@/app/actions/agenda";
import type { ListItem } from "@/lib/supply";
import { WeekStrip } from "@/components/agenda/WeekStrip";
import { AgendaList } from "@/components/agenda/AgendaList";
import { SupplyPanel } from "@/components/SupplyPanel";
import panel from "@/components/panel.module.css";
import { Greeting } from "./Greeting";

/**
 * Captain's Log on phones; the same panels reflow into the Command Deck on desktop.
 */
export function LogDeck({
  initial,
  crew,
  supply,
  live = true,
}: {
  initial: { from: Ymd; to: Ymd; items: AgendaItem[] };
  crew: CrewMap;
  supply: ListItem[];
  live?: boolean;
}) {
  const agenda = useAgenda(initial, live);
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
    ? agenda.items.filter((i) => i.kind === "alert" && (itemDay(i) === today || (!i.done && Date.parse(i.at!) < now)))
    : [];
  const dinner = todays.find((i) => i.kind === "dinner");
  const sim = todays.find((i) => i.kind === "sim");
  const next = agenda.items
    .filter((i) => i.at && !i.allDay && !i.done && Date.parse(i.at) > now)
    .sort((a, b) => a.at!.localeCompare(b.at!))[0];

  async function done(i: AgendaItem) {
    agenda.patch(i.id, { done: !i.done });
    const res = await setAlertDone(i.id.slice("alert:".length), !i.done);
    if (!res.ok) agenda.patch(i.id, { done: i.done });
  }

  return (
    <>
      <Greeting onDeck={today ? todays.filter((i) => !i.done).length : null} />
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
          <AgendaList items={grouped.get(selected) ?? []} crew={crew} onDone={done} emptyText="Nothing scheduled. Clear skies." />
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
          </div>
          <AgendaList items={alerts} crew={crew} onDone={done} compact emptyText="No alerts today." />
        </section>

        <section className={panel.panel} aria-label="Tonight's dinner">
          <div className={panel.panelHead}>
            <h2 className="t-label">Tonight&apos;s dinner</h2>
          </div>
          {dinner ? (
            <div className={panel.body}>
              <p className={panel.big}>{dinner.title.replace(/^Dinner: /, "")}</p>
              <p className={panel.muted}>{dinner.ownerId ? `${crew[dinner.ownerId]?.name ?? "Crew"} is cooking` : "Cook not set"}</p>
            </div>
          ) : (
            <p className={panel.muted}>Nothing planned yet. The Galley opens in phase 6.</p>
          )}
        </section>

        <section className={panel.panel} aria-label="Today's sim">
          <div className={panel.panelHead}>
            <h2 className="t-label">Today&apos;s sim</h2>
          </div>
          {sim ? <p className={panel.big}>{sim.title}</p> : <p className={panel.muted}>Training Sims opens in phase 5.</p>}
        </section>
      </div>
    </>
  );
}
