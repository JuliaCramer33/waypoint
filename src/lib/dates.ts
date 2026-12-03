/** Calendar dates as "YYYY-MM-DD" strings in the device's own time zone. */
export type Ymd = string;

const pad = (n: number) => String(n).padStart(2, "0");

export function ymd(d: Date): Ymd {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromYmd(s: Ymd): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: Ymd, n: number): Ymd {
  const d = fromYmd(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
}

export const todayYmd = () => ymd(new Date());

/** Weeks start on Sunday, like most US family calendars. */
export function startOfWeek(s: Ymd): Ymd {
  return addDays(s, -fromYmd(s).getDay());
}

export function startOfMonth(s: Ymd): Ymd {
  return s.slice(0, 8) + "01";
}

export function addMonths(s: Ymd, n: number): Ymd {
  const d = fromYmd(startOfMonth(s));
  d.setMonth(d.getMonth() + n);
  return ymd(d);
}

export function days(from: Ymd, count: number): Ymd[] {
  return Array.from({ length: count }, (_, i) => addDays(from, i));
}

export function weekdayShort(s: Ymd) {
  return fromYmd(s).toLocaleDateString(undefined, { weekday: "short" });
}

export function dayLabel(s: Ymd, today: Ymd = todayYmd()) {
  if (s === today) return "Today";
  if (s === addDays(today, 1)) return "Tomorrow";
  return fromYmd(s).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
}

export function monthLabel(s: Ymd) {
  return fromYmd(s).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

export function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
