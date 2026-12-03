"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { byDay, checkableBy, KIND_LABEL, ownerColor, type AgendaItem, type AgendaKind, type CrewMap } from "@/lib/agenda";
import {
  addDays,
  addMonths,
  dayLabel,
  days,
  fromYmd,
  monthLabel,
  startOfMonth,
  startOfWeek,
  todayYmd,
  weekdayShort,
  type Ymd,
} from "@/lib/dates";
import { useAgenda } from "@/lib/useAgenda";
import { setItemDone } from "@/app/actions/agenda";
import { AgendaList } from "./AgendaList";
import { useMember } from "@/components/shell/MemberContext";
import styles from "./agenda.module.css";

type View = "list" | "week" | "month";
const VIEWS: { id: View; label: string }[] = [
  { id: "list", label: "List" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
];
const KINDS = Object.keys(KIND_LABEL) as AgendaKind[];
const VIEW_KEY = "wp_plan_view";

export function FlightPlan({
  initial,
  crew,
  live = true,
}: {
  initial: { from: Ymd; to: Ymd; items: AgendaItem[] };
  crew: CrewMap;
  live?: boolean;
}) {
  const agenda = useAgenda(initial, live);
  const me = useMember();
  const [today, setToday] = useState<Ymd | null>(null);
  const [view, setView] = useState<View>("list");
  const [anchor, setAnchor] = useState<Ymd>(initial.from);
  const [selected, setSelected] = useState<Ymd>(initial.from);
  const [listWeeks, setListWeeks] = useState(4);
  const [people, setPeople] = useState<Set<string>>(new Set()); // empty = everyone
  const [kinds, setKinds] = useState<Set<AgendaKind>>(new Set());

  // Dates depend on the device's clock and time zone, so settle them on the client.
  useEffect(() => {
    const t = todayYmd();
    setToday(t);
    setSelected(t);
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(VIEW_KEY);
    } catch {}
    const v = (VIEWS.some((x) => x.id === saved) ? saved : window.matchMedia("(min-width: 1024px)").matches ? "week" : "list") as View;
    setView(v);
    setAnchor(v === "month" ? startOfMonth(t) : v === "week" ? startOfWeek(t) : t);
  }, []);

  function pickView(v: View) {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {}
    const base = today ?? anchor;
    setAnchor(v === "month" ? startOfMonth(selected ?? base) : v === "week" ? startOfWeek(selected ?? base) : base);
  }

  // The days the current view needs.
  const visible = useMemo(() => {
    if (view === "list") return { from: anchor, to: addDays(anchor, listWeeks * 7 - 1) };
    if (view === "week") return { from: anchor, to: addDays(anchor, 6) };
    const gridStart = startOfWeek(anchor);
    return { from: gridStart, to: addDays(gridStart, 41) };
  }, [view, anchor, listWeeks]);

  const { ensure } = agenda;
  useEffect(() => ensure(visible.from, visible.to), [ensure, visible.from, visible.to]);

  const filtered = useMemo(
    () =>
      agenda.items.filter(
        (i) => (!people.size || people.has(i.ownerId ?? "household")) && (!kinds.size || kinds.has(i.kind))
      ),
    [agenda.items, people, kinds]
  );
  const grouped = useMemo(() => byDay(filtered), [filtered]);

  function toggle<T>(set: Set<T>, v: T, update: (s: Set<T>) => void) {
    const next = new Set(set);
    if (next.has(v)) next.delete(v);
    else next.add(v);
    update(next);
  }

  async function done(i: AgendaItem) {
    agenda.patch(i.id, { done: !i.done });
    const res = await setItemDone(i.id, !i.done);
    if (!res.ok) agenda.patch(i.id, { done: i.done });
  }

  function shift(dir: 1 | -1) {
    if (view === "month") setAnchor(addMonths(anchor, dir));
    else setAnchor(addDays(anchor, dir * 7));
  }

  const navLabel =
    view === "month"
      ? monthLabel(anchor)
      : view === "week"
        ? `${fromYmd(anchor).toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${fromYmd(addDays(anchor, 6)).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`
        : "From today";

  const crewIds = Object.keys(crew);
  const anyVisible = days(visible.from, 42).some((d) => d <= visible.to && grouped.has(d));

  return (
    <div className={styles.listDays}>
      <div className={styles.toolbar}>
        <div className={styles.seg} role="group" aria-label="View">
          {VIEWS.map((v) => (
            <button key={v.id} aria-pressed={view === v.id} onClick={() => pickView(v.id)}>
              {v.label}
            </button>
          ))}
        </div>
        <div className={styles.nav}>
          {view !== "list" && (
            <button className={styles.navBtn} onClick={() => shift(-1)} aria-label={`Previous ${view}`}>
              <ChevronLeft size={20} />
            </button>
          )}
          {view !== "list" && (
            <span className={styles.navLabel} aria-live="polite">
              {navLabel}
            </span>
          )}
          {view !== "list" && (
            <button className={styles.navBtn} onClick={() => shift(1)} aria-label={`Next ${view}`}>
              <ChevronRight size={20} />
            </button>
          )}
          {view !== "list" && today && (
            <button
              className="btn"
              onClick={() => {
                setSelected(today);
                setAnchor(view === "month" ? startOfMonth(today) : startOfWeek(today));
              }}
            >
              Today
            </button>
          )}
        </div>
      </div>

      <div className={styles.filters} role="group" aria-label="Filter">
        {[...crewIds, "household"].map((id) => (
          <button
            key={id}
            className={styles.chip}
            aria-pressed={people.has(id)}
            onClick={() => toggle(people, id, setPeople)}
          >
            <span className={styles.chipDot} style={{ "--c": ownerColor(id === "household" ? null : id, crew) } as React.CSSProperties} />
            {id === "household" ? "Everyone" : crew[id].name}
          </button>
        ))}
        {KINDS.map((k) => (
          <button key={k} className={styles.chip} aria-pressed={kinds.has(k)} onClick={() => toggle(kinds, k, setKinds)}>
            {KIND_LABEL[k]}
          </button>
        ))}
      </div>

      {agenda.error && <p className="t-small" role="status">Couldn&apos;t load everything. Showing what arrived.</p>}

      {view === "list" &&
        (anyVisible ? (
          <>
            {days(visible.from, listWeeks * 7)
              .filter((d) => grouped.has(d))
              .map((d) => (
                <section key={d} className={styles.dayGroup}>
                  <h2 className={`t-label ${styles.dayHead}`}>
                    <span>{dayLabel(d, today ?? undefined)}</span>
                  </h2>
                  <AgendaList items={grouped.get(d)!} crew={crew} onDone={done} canCheck={checkableBy(me)} />
                </section>
              ))}
            <button className={`btn ${styles.more}`} onClick={() => setListWeeks((w) => w + 4)}>
              Show 4 more weeks
            </button>
          </>
        ) : (
          <Empty more={() => setListWeeks((w) => w + 4)} />
        ))}

      {view === "week" && (
        <div className={styles.week}>
          {days(anchor, 7).map((d) => (
            <section key={d} className={`${styles.dayGroup} ${d === today ? styles.todayCol : ""}`}>
              <h2 className={`t-label ${styles.dayHead}`}>
                <span>{weekdayShort(d)}</span>
                <span>{fromYmd(d).getDate()}</span>
              </h2>
              <AgendaList items={grouped.get(d) ?? []} crew={crew} onDone={done} canCheck={checkableBy(me)} compact emptyText="—" />
            </section>
          ))}
        </div>
      )}

      {view === "month" && (
        <>
          <div className={styles.month} role="group" aria-label={monthLabel(anchor)}>
            {days(startOfWeek(anchor), 7).map((d) => (
              <div key={d} className={`t-label ${styles.mHead}`} aria-hidden>
                {weekdayShort(d)}
              </div>
            ))}
            {days(startOfWeek(anchor), 42).map((d) => {
              const its = grouped.get(d) ?? [];
              const owners = [...new Set(its.map((i) => i.ownerId))].slice(0, 4);
              return (
                <button
                  key={d}
                  className={`${styles.mCell} ${d.slice(0, 7) !== anchor.slice(0, 7) ? styles.mOut : ""} ${d === today ? styles.mToday : ""}`}
                  aria-pressed={d === selected}
                  onClick={() => setSelected(d)}
                  aria-label={`${fromYmd(d).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}, ${its.length} ${its.length === 1 ? "item" : "items"}`}
                >
                  <span className={styles.mNum}>{fromYmd(d).getDate()}</span>
                  <span className={styles.dots} aria-hidden>
                    {owners.map((o) => (
                      <span key={o ?? "hh"} className={styles.dot} style={{ "--c": ownerColor(o, crew) } as React.CSSProperties} />
                    ))}
                  </span>
                  <span className={styles.mTitles} aria-hidden>
                    {its.slice(0, 3).map((i) => (
                      <span key={i.id} style={{ "--c": ownerColor(i.ownerId, crew) } as React.CSSProperties}>
                        {i.title}
                      </span>
                    ))}
                    {its.length > 3 && <span>+{its.length - 3} more</span>}
                  </span>
                </button>
              );
            })}
          </div>
          <section className={styles.dayGroup}>
            <h2 className={`t-label ${styles.dayHead}`}>
              <span>{dayLabel(selected, today ?? undefined)}</span>
            </h2>
            <AgendaList items={grouped.get(selected) ?? []} crew={crew} onDone={done} canCheck={checkableBy(me)} />
          </section>
        </>
      )}
    </div>
  );
}

function Empty({ more }: { more: () => void }) {
  return (
    <div className={styles.empty}>
      <div className={`dot-grid ${styles.emptyDots}`} aria-hidden />
      <div className={styles.emptyInner}>
        <p className="t-heading">Clear skies</p>
        <p className="t-small">
          Nothing scheduled in the next few weeks. Dinners, reminders and sims show up here as those sections come
          online, and Google Calendar events once sync is connected.
        </p>
        <button className="btn" onClick={more}>
          Look further ahead
        </button>
      </div>
    </div>
  );
}
