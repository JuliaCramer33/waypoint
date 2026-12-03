/** Small time-zone helpers built on Intl, so server code can think in a device's local time. */

const WD = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;
export type Weekday = (typeof WD)[number];

export function validTz(tz: unknown): string {
  if (typeof tz !== "string" || tz.length > 64) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

export function localParts(at: Date, tz: string) {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
  });
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
  return {
    y: Number(p.year),
    m: Number(p.month),
    d: Number(p.day),
    h: Number(p.hour),
    min: Number(p.minute),
    wd: WD[["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday)],
    ymd: `${p.year}-${p.month}-${p.day}`,
  };
}

/** The UTC instant for a wall-clock time in a zone. */
export function zonedToUtc(y: number, m: number, d: number, h: number, min: number, tz: string): Date {
  let guess = Date.UTC(y, m - 1, d, h, min);
  for (let i = 0; i < 3; i++) {
    const p = localParts(new Date(guess), tz);
    const diff = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min) - Date.UTC(y, m - 1, d, h, min);
    if (!diff) break;
    guess -= diff;
  }
  return new Date(guess);
}

export function daysBetween(fromYmd: string, toYmd: string) {
  return Math.round((Date.parse(`${toYmd}T00:00:00Z`) - Date.parse(`${fromYmd}T00:00:00Z`)) / 86400000);
}

/** Next time a repeating alert is due after `after`, at the same local time of day. */
export function nextOccurrence(dueIso: string, rule: string, tz: string, after = new Date()): string | null {
  const m = /^FREQ=(DAILY|WEEKLY)(?:;BYDAY=([A-Z,]+))?$/.exec(rule);
  if (!m) return null;
  const start = localParts(new Date(dueIso), tz);
  const days = m[1] === "DAILY" ? null : new Set((m[2] ?? start.wd).split(","));
  const base = Date.UTC(start.y, start.m - 1, start.d);
  for (let i = 1; i <= 400; i++) {
    const day = new Date(base + i * 86400000);
    if (days && !days.has(WD[day.getUTCDay()])) continue;
    const at = zonedToUtc(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), start.h, start.min, tz);
    if (at > after) return at.toISOString();
  }
  return null;
}

/** Inside quiet hours (e.g. 21 to 7) for this zone right now? */
export function isQuiet(at: Date, tz: string, start: number, end: number) {
  const h = localParts(at, tz).h;
  return start === end ? false : start < end ? h >= start && h < end : h >= start || h < end;
}
