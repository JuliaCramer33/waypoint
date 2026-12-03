"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Always-on tablet chores: keep the screen awake, catch up after Wi-Fi drops,
 * and reload once a night (around 3:30) to pick up new versions of the app.
 */
export function useCounterDevice(onReconnect?: () => void) {
  const router = useRouter();

  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    async function wake() {
      try {
        if (document.visibilityState === "visible" && "wakeLock" in navigator) {
          lock = await navigator.wakeLock.request("screen");
        }
      } catch {
        // Not allowed right now (battery saver, unsupported browser); try again on the next visibility change.
      }
    }
    function onVisible() {
      if (!stopped && document.visibilityState === "visible") wake();
    }
    function onOnline() {
      router.refresh();
      onReconnect?.();
    }

    const next = new Date();
    next.setHours(3, 30, 0, 0);
    if (next.getTime() <= Date.now()) next.setDate(next.getDate() + 1);
    const reload = setTimeout(() => window.location.reload(), next.getTime() - Date.now());

    wake();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      stopped = true;
      clearTimeout(reload);
      lock?.release().catch(() => {});
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, [router, onReconnect]);
}

/** Call onIdle after `ms` without a touch, click, key or scroll. */
export function useIdle(ms: number, onIdle: () => void, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    let t = setTimeout(onIdle, ms);
    const reset = () => {
      clearTimeout(t);
      t = setTimeout(onIdle, ms);
    };
    const events = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    return () => {
      clearTimeout(t);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [ms, onIdle, enabled]);
}
