"use client";

import { useCallback } from "react";
import { lock } from "@/app/actions/airlock";
import { useCounterDevice, useIdle } from "./useCounterDevice";

const IDLE_MS = 60 * 1000;

/** On the counter tablet, a personal view locks itself and returns to the Bridge after a minute untouched. */
export function CounterGuard() {
  useCounterDevice();
  const onIdle = useCallback(() => {
    lock();
  }, []);
  useIdle(IDLE_MS, onIdle);
  return null;
}
