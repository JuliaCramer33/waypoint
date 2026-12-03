"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Moon, Settings, X } from "lucide-react";
import { byDay, checkableBy, itemDay, type AgendaItem, type CrewMap } from "@/lib/agenda";
import { addDays, days, fromYmd, timeLabel, todayYmd, type Ymd } from "@/lib/dates";
import { useAgenda } from "@/lib/useAgenda";
import { setItemDone } from "@/app/actions/agenda";
import type { CrewMember } from "@/lib/crew";
import type { ListItem, UsualItem } from "@/lib/supply";
import { AgendaList } from "@/components/agenda/AgendaList";
import { SupplyRun } from "@/app/(ship)/supply/SupplyRun";
import { useCounterDevice, useIdle } from "@/components/counter/useCounterDevice";
import styles from "./bridge.module.css";

type Night = { start: number; end: number; enabled: boolean };
const NIGHT_KEY = "wp_night";
const DEFAULT_NIGHT: Night = { start: 21, end: 6, enabled: true };
const WAKE_MS = 2 * 60 * 1000;

function inNight(n: Night, h: number) {
  if (!n.enabled) return false;
  return n.start > n.end ? h >= n.start || h < n.end : h >= n.start && h < n.end;
}
function partOfDay(h: number) {
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}
const hourLabel = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: "numeric" });

export function Bridge({
  householdName,
  crew,
  crewMap,
  initial,
  supply,
  usual,
  live = true,
}: {
  householdName: string;
  crew: CrewMember[];
  crewMap: CrewMap;
  initial: { from: Ymd; to: Ymd; items: AgendaItem[] };
  supply: ListItem[];
  usual: UsualItem[];
  live?: boolean;
}) {
  const agenda = useAgenda(initial, live, "household");
  const [now, setNow] = useState<Date | null>(null);
  const [night, setNight] = useState<Night>(DEFAULT_NIGHT);
  const [awake, setAwake] = useState(false);
  const [settings, setSettings] = useState(false);

  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 15_000);
    try {
      const saved = JSON.parse(localStorage.getItem(NIGHT_KEY) ?? "null");
      if (saved && typeof saved.start === "number") setNight({ ...DEFAULT_NIGHT, ...saved });
    } catch {}
    return () => clearInterval(t);
  }, []);

  useCounterDevice(agenda.refetch);
  const sleep = useCallback(() => setAwake(false), []);
  useIdle(WAKE_MS, sleep, awake);

  const today = now ? todayYmd() : null;
  const { ensure } = agenda;
  useEffect(() => {
    if (today) ensure(today, addDays(today, 7));
  }, [ensure, today]);

  const grouped = useMemo(() => byDay(agenda.items), [agenda.items]);

  function saveNight(n: Night) {
    setNight(n);
    try {
      localStorage.setItem(NIGHT_KEY, JSON.stringify(n));
    } catch {}
  }

  async function done(i: AgendaItem) {
    agenda.patch(i.id, { done: !i.done });
    const res = await setItemDone(i.id, !i.done, "household");
    if (!res.ok) agenda.patch(i.id, { done: i.done });
  }

  if (!now || !today) return <main className={styles.bridge} />;

  const h = now.getHours();
  const isNight = inNight(night, h) && !awake;
  const tomorrow = addDays(today, 1);
  const tonight = (grouped.get(today) ?? []).find((i) => i.kind === "dinner");
  const alerts = agenda.items.filter(
    (i) => i.kind === "alert" && (itemDay(i) === today || (!i.done && Date.parse(i.at!) < now.getTime()))
  );
  const clock = now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const dateLine = now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  if (isNight) {
    const tItems = grouped.get(tomorrow) ?? [];
    const firstEvent = tItems.find((i) => i.kind === "event" || i.kind === "alert");
    const tDinner = tItems.find((i) => i.kind === "dinner");
    return (
      <main className={styles.night} onPointerDown={() => setAwake(true)} aria-label="Night mode. Touch to wake.">
        <div className={styles.nightDrift}>
          <p className={styles.nightClock}>{clock}</p>
          <p className={styles.nightLine}>
            Tomorrow:{" "}
            {firstEvent
              ? `${firstEvent.allDay || !firstEvent.at ? "" : timeLabel(firstEvent.at) + " "}${firstEvent.title}`
              : "nothing scheduled"}
          </p>
          <p className={styles.nightLine}>{tDinner ? tDinner.title : "Dinner: not planned yet"}</p>
        </div>
      </main>
    );
  }

  const week = days(today, 7);

  return (
    <main className={styles.bridge}>
      <header className={styles.head}>
        <div className={`dot-grid ${styles.dots}`} aria-hidden />
        <div className={styles.headCopy}>
          <p className="t-label">
            {householdName} · {dateLine}
          </p>
          <h1 className={styles.greeting}>{partOfDay(h)}, crew</h1>
        </div>
        <p className={styles.clock}>{clock}</p>
        <button className={styles.iconBtn} onClick={() => setSettings(true)} aria-label="Counter settings">
          <Settings size={24} strokeWidth={1.5} />
        </button>
      </header>

      <section className={styles.week} aria-label="This week">
        {[week[0], week.slice(1)].map((group, gi) =>
          gi === 0 ? (
            <div key="today" className={`${styles.col} ${styles.colToday}`}>
              <h2 className={styles.colHead}>
                <span>Today</span>
                <span className={styles.colNum}>{fromYmd(today).getDate()}</span>
              </h2>
              <AgendaList items={grouped.get(today) ?? []} crew={crewMap} onDone={done} canCheck={checkableBy(null)} emptyText="Nothing scheduled. Clear skies." />
            </div>
          ) : (
            <div key="rest" className={styles.rest}>
              {(group as Ymd[]).map((d) => (
                <div key={d} className={styles.col}>
                  <h2 className={styles.colHead}>
                    <span>{d === tomorrow ? "Tomorrow" : fromYmd(d).toLocaleDateString(undefined, { weekday: "short" })}</span>
                    <span className={styles.colNum}>{fromYmd(d).getDate()}</span>
                  </h2>
                  <AgendaList items={grouped.get(d) ?? []} crew={crewMap} compact emptyText="—" />
                </div>
              ))}
            </div>
          )
        )}
      </section>

      <div className={styles.side}>
        <section className={styles.panel} aria-label="Tonight's dinner">
          <h2 className="t-label">Tonight&apos;s dinner</h2>
          {tonight ? (
            <>
              <p className={styles.big}>{tonight.title.replace(/^Dinner: /, "")}</p>
              <p className="t-small">{tonight.ownerId ? `${crewMap[tonight.ownerId]?.name ?? "Crew"} is cooking` : "Cook not set"}</p>
            </>
          ) : (
            <p className="t-small">Nothing planned yet.</p>
          )}
        </section>
        <section className={styles.panel} aria-label="Household alerts">
          <h2 className="t-label">Ship&apos;s Alerts</h2>
          <AgendaList items={alerts} crew={crewMap} onDone={done} canCheck={checkableBy(null)} compact emptyText="No household alerts today." />
        </section>
      </div>

      <section className={`${styles.panel} ${styles.supply}`} aria-label="Supply Run">
        <h2 className="t-label">Supply Run</h2>
        <SupplyRun initialItems={supply} initialUsual={usual} crew={crewMap} live={live} />
      </section>

      <nav className={styles.crew} aria-label="Open your Captain's Log">
        <p className="t-label">Tap your name</p>
        <ul>
          {crew.map((m) => (
            <li key={m.id}>
              <Link href={`/airlock?member=${m.id}`} className={styles.avatar} style={{ "--c": `var(--crew-${m.crew_color})` } as React.CSSProperties}>
                <span className={styles.initial} aria-hidden>
                  {m.name.slice(0, 1).toUpperCase()}
                </span>
                {m.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {settings && (
        <div className={styles.scrim} role="dialog" aria-modal="true" aria-labelledby="counter-settings">
          <div className={styles.sheet}>
            <div className={styles.sheetHead}>
              <h2 id="counter-settings" className="t-heading">
                Counter settings
              </h2>
              <button className={styles.iconBtn} onClick={() => setSettings(false)} aria-label="Close">
                <X size={24} />
              </button>
            </div>
            <label className={styles.toggle}>
              <input type="checkbox" checked={night.enabled} onChange={(e) => saveNight({ ...night, enabled: e.target.checked })} />
              <Moon size={20} aria-hidden /> Night mode (dim to a clock)
            </label>
            <div className={styles.hours}>
              <label>
                <span className="t-label">Starts</span>
                <select className="input" value={night.start} onChange={(e) => saveNight({ ...night, start: Number(e.target.value) })}>
                  {Array.from({ length: 24 }, (_, i) => (
                    <option key={i} value={i}>
                      {hourLabel(i)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="t-label">Ends</span>
                <select className="input" value={night.end} onChange={(e) => saveNight({ ...night, end: Number(e.target.value) })}>
                  {Array.from({ length: 24 }, (_, i) => (
                    <option key={i} value={i}>
                      {hourLabel(i)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="t-small">
              Personal views lock and come back here after a minute untouched. These settings live on this tablet only.
            </p>
            <button className="btn btn-primary" onClick={() => setSettings(false)}>
              Done
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
