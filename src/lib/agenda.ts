import type { CrewColor } from "./crew";
import { ymd, type Ymd } from "./dates";

export type AgendaKind = "event" | "dinner" | "alert" | "duty" | "sim";

export const KIND_LABEL: Record<AgendaKind, string> = {
  event: "Events",
  dinner: "Dinners",
  alert: "Reminders",
  duty: "Duties",
  sim: "Sims",
};

/** One thing on the calendar, from any source. */
export type AgendaItem = {
  id: string; // "<kind>:<row id>"
  kind: AgendaKind;
  title: string;
  date?: Ymd; // date-only items (dinners, sims, all-day events)
  at?: string; // ISO timestamp for timed items
  allDay: boolean;
  ownerId: string | null; // null = the whole household
  done?: boolean;
  repeat?: boolean; // a chore's daily copy; views show these for the coming week only
  xp?: number;
  note?: string; // extra line detail, e.g. "Due Fri, Dec 25"
};

/** Items that can be checked off from any view. */
export const isCheckable = (i: AgendaItem) => i.kind === "alert" || i.kind === "duty";

/** Not done and its day (or time) has passed. Chores never go overdue; they reset daily. */
export function isOverdue(i: AgendaItem, today: string, now = Date.now()) {
  if (i.done || i.repeat) return false;
  if (i.kind === "alert" && i.at) return Date.parse(i.at) < now;
  if (i.kind === "duty" && i.date) return i.date < today;
  return false;
}

export type CrewMap = Record<string, { name: string; color: CrewColor }>;

export function itemDay(i: AgendaItem): Ymd {
  return i.date ?? ymd(new Date(i.at!));
}

/** All-day first, then by time. */
export function sortAgenda(items: AgendaItem[]) {
  return [...items].sort((a, b) => {
    if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
    return (a.at ?? "").localeCompare(b.at ?? "") || a.title.localeCompare(b.title);
  });
}

export function byDay(items: AgendaItem[]): Map<Ymd, AgendaItem[]> {
  const m = new Map<Ymd, AgendaItem[]>();
  for (const i of items) {
    const d = itemDay(i);
    m.set(d, [...(m.get(d) ?? []), i]);
  }
  for (const [k, v] of m) m.set(k, sortAgenda(v));
  return m;
}

/** CSS color for an owner's stripe or dot: crew color, or ship cyan for the household. */
export function ownerColor(ownerId: string | null, crew: CrewMap) {
  const c = ownerId ? crew[ownerId]?.color : undefined;
  return c ? `var(--crew-${c}-text)` : "var(--ship-text)";
}

/** Adults check anything; kids their own and the household's; the counter only the household's. */
export function checkableBy(viewer: { id: string; role: "adult" | "kid" } | null) {
  return (i: AgendaItem) => i.ownerId === null || (viewer !== null && (viewer.role === "adult" || i.ownerId === viewer.id));
}
