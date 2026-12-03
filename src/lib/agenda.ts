import type { CrewColor } from "./crew";
import { ymd, type Ymd } from "./dates";

export type AgendaKind = "event" | "dinner" | "alert" | "sim";

export const KIND_LABEL: Record<AgendaKind, string> = {
  event: "Events",
  dinner: "Dinners",
  alert: "Reminders",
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
};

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
