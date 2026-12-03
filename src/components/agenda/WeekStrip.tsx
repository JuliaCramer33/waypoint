"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { ownerColor, type AgendaItem, type CrewMap } from "@/lib/agenda";
import { addDays, days, fromYmd, todayYmd, weekdayShort, type Ymd } from "@/lib/dates";
import styles from "./agenda.module.css";

/** Seven days with today highlighted and a dot per person who has something that day. */
export function WeekStrip({
  start,
  selected,
  onSelect,
  onShift,
  byDay,
  crew,
}: {
  start: Ymd;
  selected: Ymd;
  onSelect: (d: Ymd) => void;
  onShift?: (start: Ymd) => void;
  byDay: Map<Ymd, AgendaItem[]>;
  crew: CrewMap;
}) {
  const today = todayYmd();
  return (
    <div className={styles.strip} role="group" aria-label="Week">
      {onShift ? (
        <button className={styles.navBtn} onClick={() => onShift(addDays(start, -7))} aria-label="Previous week">
          <ChevronLeft size={20} />
        </button>
      ) : (
        <span />
      )}
      {days(start, 7).map((d) => {
        const owners = [...new Set((byDay.get(d) ?? []).map((i) => i.ownerId))].slice(0, 4);
        const count = byDay.get(d)?.length ?? 0;
        return (
          <button
            key={d}
            className={`${styles.day} ${d === today ? styles.isToday : ""}`}
            aria-pressed={d === selected}
            onClick={() => onSelect(d)}
            aria-label={`${fromYmd(d).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}, ${count} ${count === 1 ? "item" : "items"}`}
          >
            <span className={styles.dow}>{weekdayShort(d)}</span>
            <span className={styles.num}>{fromYmd(d).getDate()}</span>
            <span className={styles.dots} aria-hidden>
              {owners.map((o) => (
                <span key={o ?? "hh"} className={styles.dot} style={{ "--c": ownerColor(o, crew) } as React.CSSProperties} />
              ))}
            </span>
          </button>
        );
      })}
      {onShift ? (
        <button className={styles.navBtn} onClick={() => onShift(addDays(start, 7))} aria-label="Next week">
          <ChevronRight size={20} />
        </button>
      ) : (
        <span />
      )}
    </div>
  );
}
