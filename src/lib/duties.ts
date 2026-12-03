import type { AgendaItem } from "./agenda";
import { addDays, fromYmd, type Ymd } from "./dates";

export type DutyKind = "todo" | "chore" | "homework";

export const DUTY_KIND_LABEL: Record<DutyKind, string> = {
  todo: "To-do",
  chore: "Chore",
  homework: "Homework",
};

export type Duty = {
  id: string;
  kind: DutyKind;
  title: string;
  assignee_id: string | null;
  due_on: Ymd | null;
  repeat_days: number[];
  subject: string | null;
  notes: string | null;
  xp: number;
  done_at: string | null;
  created_by: string | null;
  created_at: string;
};

export type DutyLog = { duty_id: string; on_date: Ymd; member_id: string | null; xp: number };

export const DUTY_COLUMNS =
  "id, kind, title, assignee_id, due_on, repeat_days, subject, notes, xp, done_at, created_by, created_at";

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Is this chore on for that day? No days picked means every day. */
export function choreOn(d: Pick<Duty, "repeat_days">, day: Ymd) {
  return !d.repeat_days.length || d.repeat_days.includes(fromYmd(day).getDay());
}

export function repeatLabel(days: number[]) {
  if (!days.length || days.length === 7) return "Every day";
  const s = [...days].sort();
  if (s.join() === "1,2,3,4,5") return "Weekdays";
  if (s.join() === "0,6") return "Weekends";
  return s.map((d) => WEEKDAYS[d]).join(", ");
}

export function dutyTitle(d: Pick<Duty, "kind" | "title" | "subject">) {
  return d.kind === "homework" && d.subject ? `${d.subject}: ${d.title}` : d.title;
}

/**
 * Duties as calendar items. To-dos and homework sit on their due date; chores
 * repeat on their days inside [from, to]. Chore item ids carry the date so
 * each day can be checked off on its own.
 */
export function dutyItems(duties: Duty[], logs: DutyLog[], from: Ymd, to: Ymd): AgendaItem[] {
  const done = new Set(logs.map((l) => `${l.duty_id}:${l.on_date}`));
  const out: AgendaItem[] = [];
  for (const d of duties) {
    if (d.kind === "chore") {
      for (let day = from; day <= to; day = addDays(day, 1)) {
        if (!choreOn(d, day)) continue;
        out.push({
          id: `duty:${d.id}:${day}`,
          kind: "duty",
          title: d.title,
          date: day,
          allDay: true,
          ownerId: d.assignee_id,
          done: done.has(`${d.id}:${day}`),
          repeat: true,
          xp: d.xp,
        });
      }
    } else if (d.due_on) {
      out.push({
        id: `duty:${d.id}`,
        kind: "duty",
        title: dutyTitle(d),
        date: d.due_on,
        allDay: true,
        ownerId: d.assignee_id,
        done: Boolean(d.done_at),
      });
    }
  }
  return out;
}
