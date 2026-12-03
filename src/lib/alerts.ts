export type Alert = {
  id: string;
  title: string;
  owner_id: string | null;
  due_at: string | null;
  repeat_rule: string | null;
  push: boolean;
  done_at: string | null;
  dinner_id: string | null;
  created_by: string | null;
};
export const ALERT_COLUMNS = "id, title, owner_id, due_at, repeat_rule, push, done_at, dinner_id, created_by";

export type Repeat = "none" | "daily" | "weekdays" | "weekly";
export const REPEAT_LABEL: Record<Repeat, string> = {
  none: "Once",
  daily: "Every day",
  weekdays: "Weekdays",
  weekly: "Every week",
};
const WD = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

export function ruleFor(repeat: Repeat, due: Date | null): string | null {
  if (repeat === "daily") return "FREQ=DAILY";
  if (repeat === "weekdays") return "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR";
  if (repeat === "weekly") return `FREQ=WEEKLY;BYDAY=${WD[(due ?? new Date()).getDay()]}`;
  return null;
}

export function repeatLabelOf(rule: string | null): string | null {
  if (!rule) return null;
  if (rule === "FREQ=DAILY") return "Every day";
  if (rule === "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR") return "Weekdays";
  const m = /BYDAY=([A-Z,]+)$/.exec(rule);
  if (m) {
    const names = { SU: "Sun", MO: "Mon", TU: "Tue", WE: "Wed", TH: "Thu", FR: "Fri", SA: "Sat" } as Record<string, string>;
    return `Every ${m[1].split(",").map((d) => names[d]).join(", ")}`;
  }
  return "Repeats";
}
