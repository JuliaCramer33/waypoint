import { addDays, type Ymd } from "./dates";

export type SimCategory = "strength" | "cardio" | "mobility" | "quick";
export type Impact = "low" | "med" | "high";

export const CATEGORY_LABEL: Record<SimCategory, string> = {
  strength: "Strength",
  cardio: "Cardio",
  mobility: "Mobility",
  quick: "Quick 10-min",
};
export const IMPACT_LABEL: Record<Impact, string> = { low: "Low impact", med: "Medium impact", high: "High impact" };

/** One move in a sim. `amount` is reps or time as written: "10", "30 s", "20 min". */
export type Move = { name: string; sets?: number; amount?: string; notes?: string; video?: string };

export type Sim = {
  id: string;
  name: string;
  category: SimCategory;
  minutes: number;
  impact: Impact;
  xp: number;
  moves: Move[];
  created_by: string | null;
};

export type PlanDay = { date: Ymd; sim_id: string | null; is_rest: boolean };
export type SimLog = { sim_id: string | null; on_date: Ymd; xp_awarded: number };

export const SIM_COLUMNS = "id, name, category, minutes, impact, xp, moves, created_by";

export function moveLine(m: Move) {
  const dose = [m.sets ? `${m.sets} ×` : null, m.amount].filter(Boolean).join(" ");
  return dose ? `${m.name} · ${dose}` : m.name;
}

/**
 * Days in a row with a finished sim. Rest days and unplanned days pause the
 * streak rather than break it; only a planned sim that didn't happen ends it.
 * Today doesn't count against it until it's over.
 */
export function streak(logs: SimLog[], plan: PlanDay[], today: Ymd): number {
  const done = new Set(logs.map((l) => l.on_date));
  if (!done.size) return 0;
  const planned = new Map(plan.map((p) => [p.date, p]));
  const earliest = [...done].sort()[0];
  let n = 0;
  let d = done.has(today) ? today : addDays(today, -1);
  while (d >= earliest) {
    if (done.has(d)) n++;
    else {
      const p = planned.get(d);
      if (p && p.sim_id && !p.is_rest) break;
    }
    d = addDays(d, -1);
  }
  return n;
}

/** Rotating lines for a finished sim. Warm, dry, never guilt. */
export const CHEERS = [
  "Sim complete. Systems nominal.",
  "Logged. The hull thanks you.",
  "That's one for the log. Well flown.",
  "Training complete. Coffee is authorized.",
  "Nice work. Engines warm, crew happy.",
  "Done and dusted. The ship notices.",
  "Course held. Good flying, Captain.",
  "Another one in the books. Steady as she goes.",
];

export function cheerFor(seed: string) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return CHEERS[h % CHEERS.length];
}

/** A general, low-impact starter bank. Edit freely; nothing here is medical advice. */
export const STARTER_SIMS: Omit<Sim, "id" | "created_by">[] = [
  {
    name: "Upper body + core",
    category: "strength",
    minutes: 35,
    impact: "low",
    xp: 40,
    moves: [
      { name: "Wall or knee push-ups", sets: 3, amount: "10" },
      { name: "Band rows", sets: 3, amount: "12" },
      { name: "Light dumbbell shoulder press", sets: 3, amount: "10" },
      { name: "Dead bug", sets: 3, amount: "8 each side" },
      { name: "Forearm plank", sets: 3, amount: "30 s", notes: "Knees down is fine." },
    ],
  },
  {
    name: "Lower body basics",
    category: "strength",
    minutes: 30,
    impact: "low",
    xp: 40,
    moves: [
      { name: "Chair squats", sets: 3, amount: "10" },
      { name: "Glute bridges", sets: 3, amount: "12" },
      { name: "Step-ups on a low step", sets: 3, amount: "8 each leg" },
      { name: "Calf raises", sets: 3, amount: "15" },
      { name: "Side-lying leg lifts", sets: 2, amount: "12 each side" },
    ],
  },
  {
    name: "Brisk walk",
    category: "cardio",
    minutes: 30,
    impact: "low",
    xp: 35,
    moves: [
      { name: "Easy warm-up walk", amount: "5 min" },
      { name: "Brisk walk", amount: "20 min", notes: "Able to talk, not sing." },
      { name: "Cool-down walk", amount: "5 min" },
    ],
  },
  {
    name: "Bike or elliptical intervals",
    category: "cardio",
    minutes: 25,
    impact: "low",
    xp: 40,
    moves: [
      { name: "Warm-up, easy", amount: "5 min" },
      { name: "Harder 1 min, easy 2 min", sets: 6, amount: "3 min" },
      { name: "Cool-down, easy", amount: "2 min" },
    ],
  },
  {
    name: "Gentle full-body stretch",
    category: "mobility",
    minutes: 20,
    impact: "low",
    xp: 25,
    moves: [
      { name: "Cat-cow", sets: 2, amount: "8" },
      { name: "Child's pose", amount: "45 s" },
      { name: "Standing hamstring stretch", sets: 2, amount: "30 s each side" },
      { name: "Hip flexor stretch", sets: 2, amount: "30 s each side" },
      { name: "Doorway chest stretch", sets: 2, amount: "30 s" },
      { name: "Supine twist", amount: "30 s each side" },
    ],
  },
  {
    name: "Wake-up mobility",
    category: "quick",
    minutes: 10,
    impact: "low",
    xp: 20,
    moves: [
      { name: "Neck rolls", amount: "30 s" },
      { name: "Arm circles", sets: 2, amount: "20 s" },
      { name: "Cat-cow", sets: 2, amount: "8" },
      { name: "Hip circles", sets: 2, amount: "10 each way" },
      { name: "Standing reach and fold", sets: 2, amount: "6" },
    ],
  },
  {
    name: "Core in 10",
    category: "quick",
    minutes: 10,
    impact: "low",
    xp: 20,
    moves: [
      { name: "Dead bug", sets: 2, amount: "8 each side" },
      { name: "Bird dog", sets: 2, amount: "8 each side" },
      { name: "Side plank on knees", sets: 2, amount: "20 s each side" },
      { name: "Glute bridge", sets: 2, amount: "12" },
    ],
  },
  {
    name: "Desk break",
    category: "quick",
    minutes: 10,
    impact: "low",
    xp: 15,
    moves: [
      { name: "Chair squats", sets: 2, amount: "10" },
      { name: "Wall push-ups", sets: 2, amount: "10" },
      { name: "Shoulder rolls", amount: "30 s" },
      { name: "March in place", amount: "2 min" },
    ],
  },
];
