import type { CrewMap } from "./agenda";
import type { CrewColor } from "./crew";

export function toCrewMap(rows: { id: string; name: string; crew_color: CrewColor }[] | null): CrewMap {
  const m: CrewMap = {};
  for (const r of rows ?? []) m[r.id] = { name: r.name, color: r.crew_color };
  return m;
}
