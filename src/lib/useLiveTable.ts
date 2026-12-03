"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabaseBrowser } from "./supabaseBrowser";
import { realtimeToken } from "@/app/actions/supply";

export type LiveEvent<T> =
  | { type: "INSERT" | "UPDATE"; row: T }
  | { type: "DELETE"; id: string };

const REFRESH_MS = 45 * 60 * 1000; // tokens last an hour

/**
 * Subscribe to one household table. Changes arrive through Supabase Realtime,
 * filtered by RLS with the crew member's own token. When the app comes back to
 * the foreground (a phone waking up), the page re-fetches to catch anything missed.
 */
export function useLiveTable<T extends { id: string }>(
  table: string,
  onEvent: (e: LiveEvent<T>) => void,
  enabled = true
) {
  const handler = useRef(onEvent);
  handler.current = onEvent;
  const router = useRouter();

  useEffect(() => {
    if (!enabled) return;
    const supabase = supabaseBrowser();
    let channel: RealtimeChannel | null = null;
    let timer: ReturnType<typeof setInterval> | undefined;
    let cancelled = false;

    async function connect() {
      const auth = await realtimeToken();
      if (!auth || cancelled) return;
      supabase.realtime.setAuth(auth.token);
      channel = supabase
        .channel(`${table}:${auth.householdId}:${Math.random().toString(36).slice(2, 8)}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table, filter: `household_id=eq.${auth.householdId}` },
          (payload) => {
            if (payload.eventType === "DELETE") {
              const id = (payload.old as { id?: string }).id;
              if (id) handler.current({ type: "DELETE", id });
            } else {
              handler.current({ type: payload.eventType, row: payload.new as T });
            }
          }
        )
        .subscribe();
      timer = setInterval(async () => {
        const next = await realtimeToken();
        if (next) supabase.realtime.setAuth(next.token);
      }, REFRESH_MS);
    }

    function onVisible() {
      if (document.visibilityState === "visible") router.refresh();
    }

    connect();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      if (channel) supabase.removeChannel(channel);
    };
  }, [table, router, enabled]);
}
