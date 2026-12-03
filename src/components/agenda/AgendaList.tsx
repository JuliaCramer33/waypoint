"use client";

import { CalendarDays, Check, CookingPot, Dumbbell, BellRing, ListChecks } from "lucide-react";
import { isCheckable, isOverdue, ownerColor, type AgendaItem, type AgendaKind, type CrewMap } from "@/lib/agenda";
import { timeLabel, todayYmd } from "@/lib/dates";
import styles from "./agenda.module.css";

const ICON: Record<AgendaKind, typeof CalendarDays> = {
  event: CalendarDays,
  dinner: CookingPot,
  alert: BellRing,
  duty: ListChecks,
  sim: Dumbbell,
};

/** A day's items: time, owner stripe, title. Reminders get a Done button when onDone is given. */
export function AgendaList({
  items,
  crew,
  onDone,
  canCheck = () => true,
  compact,
  emptyText = "Nothing scheduled.",
}: {
  items: AgendaItem[];
  crew: CrewMap;
  onDone?: (item: AgendaItem) => void;
  /** Whether this viewer may check the item off (RLS has the final say). */
  canCheck?: (item: AgendaItem) => boolean;
  compact?: boolean;
  emptyText?: string;
}) {
  if (!items.length) return <p className={styles.none}>{emptyText}</p>;
  const now = Date.now();
  const today = todayYmd();
  return (
    <ul className={`${styles.items} ${compact ? styles.compact : ""}`}>
      {items.map((i) => {
        const Icon = ICON[i.kind];
        const overdue = isOverdue(i, today, now);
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
                {i.note ? ` · ${i.note}` : ""}
                {compact && !i.allDay && i.at ? ` · ${timeLabel(i.at)}` : ""}
                {i.xp ? ` · +${i.xp} XP` : ""}
              </small>
            </span>
            {isCheckable(i) && onDone && canCheck(i) ? (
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
