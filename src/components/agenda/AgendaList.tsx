"use client";

import { CalendarDays, Check, CookingPot, Dumbbell, BellRing } from "lucide-react";
import { ownerColor, type AgendaItem, type AgendaKind, type CrewMap } from "@/lib/agenda";
import { timeLabel } from "@/lib/dates";
import styles from "./agenda.module.css";

const ICON: Record<AgendaKind, typeof CalendarDays> = {
  event: CalendarDays,
  dinner: CookingPot,
  alert: BellRing,
  sim: Dumbbell,
};

/** A day's items: time, owner stripe, title. Reminders get a Done button when onDone is given. */
export function AgendaList({
  items,
  crew,
  onDone,
  compact,
  emptyText = "Nothing scheduled.",
}: {
  items: AgendaItem[];
  crew: CrewMap;
  onDone?: (item: AgendaItem) => void;
  compact?: boolean;
  emptyText?: string;
}) {
  if (!items.length) return <p className={styles.none}>{emptyText}</p>;
  const now = Date.now();
  return (
    <ul className={`${styles.items} ${compact ? styles.compact : ""}`}>
      {items.map((i) => {
        const Icon = ICON[i.kind];
        const overdue = i.kind === "alert" && !i.done && i.at && Date.parse(i.at) < now;
        const who = i.ownerId ? crew[i.ownerId]?.name : "Everyone";
        return (
          <li
            key={i.id}
            className={`${styles.item} ${i.done ? styles.done : ""}`}
            style={{ "--stripe": ownerColor(i.ownerId, crew) } as React.CSSProperties}
          >
            <span className={styles.time}>{i.allDay || !i.at ? "All day" : timeLabel(i.at)}</span>
            <span className={styles.title}>
              {overdue && <span className={styles.overdue}>Overdue</span>}
              {i.title}
              <small>
                {who ?? "Crew"}
                {compact && !i.allDay && i.at ? ` · ${timeLabel(i.at)}` : ""}
              </small>
            </span>
            {i.kind === "alert" && onDone ? (
              <button
                className={styles.doneBtn}
                onClick={() => onDone(i)}
                aria-label={i.done ? `Mark ${i.title} not done` : `Mark ${i.title} done`}
              >
                {i.done ? <Check size={18} aria-hidden /> : "Done"}
              </button>
            ) : (
              <span className={styles.kind} aria-hidden>
                {i.done ? <Check size={18} /> : <Icon size={18} strokeWidth={1.5} />}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
