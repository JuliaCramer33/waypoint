"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadAgenda } from "@/app/actions/agenda";
import type { AgendaItem } from "./agenda";
import { addDays, todayYmd } from "./dates";
import type { Ymd } from "./dates";
import { useLiveTable } from "./useLiveTable";

export type AgendaRange = { from: Ymd; to: Ymd };

/**
 * Calendar items for a growing date range. Starts with what the server
 * rendered, fetches more when a view asks for days outside it, and re-fetches
 * when reminders or dinners change on another device.
 */
export function useAgenda(
  initial: AgendaRange & { items: AgendaItem[] },
  live = true,
  scope: "me" | "household" = "me"
) {
  const [range, setRange] = useState<AgendaRange>({ from: initial.from, to: initial.to });
  const [items, setItems] = useState(initial.items);
  const [error, setError] = useState(false);
  const rangeRef = useRef(range);
  rangeRef.current = range;

  useEffect(() => {
    setItems(initial.items);
    setRange({ from: initial.from, to: initial.to });
  }, [initial.items, initial.from, initial.to]);

  const fetchRange = useCallback(async (r: AgendaRange) => {
    if (!live) return; // previews render only what they were given
    const res = await loadAgenda(r.from, r.to, scope);
    setError(!res.ok);
    if (res.ok) {
      setItems(res.items);
      setRange(r);
    }
  }, [scope, live]);

  /** Make sure these days are loaded. */
  const ensure = useCallback(
    (from: Ymd, to: Ymd) => {
      const cur = rangeRef.current;
      if (from >= cur.from && to <= cur.to) return;
      fetchRange({ from: from < cur.from ? from : cur.from, to: to > cur.to ? to : cur.to });
    },
    [fetchRange]
  );

  const refetch = useCallback(() => fetchRange(rangeRef.current), [fetchRange]);
  useLiveTable("alerts", refetch, live);
  useLiveTable("dinner_plan", refetch, live);
  useLiveTable("duties", refetch, live);
  useLiveTable("duty_logs", refetch, live);

  /** Optimistic local change, e.g. ticking a reminder done. */
  const patch = useCallback((id: string, change: Partial<AgendaItem>) => {
    setItems((cur) => cur.map((i) => (i.id === id ? { ...i, ...change } : i)));
  }, []);

  // A daily chore would flood the calendar, so its copies show for the coming week only.
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => setToday(todayYmd()), []);
  const visible = useMemo(() => {
    if (!today) return items.filter((i) => !i.repeat);
    const end = addDays(today, 6);
    return items.filter((i) => !i.repeat || (i.date! >= today && i.date! <= end));
  }, [items, today]);

  return { items: visible, range, ensure, refetch, patch, error };
}
