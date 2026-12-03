export type ListItem = {
  id: string;
  name: string;
  checked: boolean;
  checked_at: string | null;
  created_at: string;
  created_by: string | null;
  store?: string | null;
  section?: string | null;
  note?: string | null;
};

export type UsualItem = { name: string; times_added: number };

export const USUAL_LIMIT = 8;

/** Unchecked first (newest on top), then checked (most recently checked first). */
export function sortItems(items: ListItem[]): ListItem[] {
  return [...items].sort((a, b) => {
    if (a.checked !== b.checked) return a.checked ? 1 : -1;
    if (a.checked) return (b.checked_at ?? "").localeCompare(a.checked_at ?? "");
    return b.created_at.localeCompare(a.created_at);
  });
}

/** The most-added items that aren't already waiting on the list. */
export function usualSuspects(usual: UsualItem[], items: ListItem[]): string[] {
  const onList = new Set(items.filter((i) => !i.checked).map((i) => i.name.toLowerCase()));
  return usual
    .filter((u) => !onList.has(u.name.toLowerCase()))
    .sort((a, b) => b.times_added - a.times_added || a.name.localeCompare(b.name))
    .slice(0, USUAL_LIMIT)
    .map((u) => u.name);
}
