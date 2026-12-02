export const CREW_COLORS = ["violet", "green", "magenta", "gold", "sky", "orange"] as const;
export type CrewColor = (typeof CREW_COLORS)[number];

export type CrewMember = {
  id: string;
  name: string;
  role: "adult" | "kid";
  is_captain: boolean;
  crew_color: CrewColor;
};

export function isCrewColor(v: unknown): v is CrewColor {
  return typeof v === "string" && (CREW_COLORS as readonly string[]).includes(v);
}

export function isPin(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}$/.test(v);
}
