import { addDays, type Ymd } from "./dates";

/**
 * A date window around "today" for server renders. The server's clock is UTC,
 * so the window is generous; the browser works out its own today inside it.
 */
export function serverWindow(before: number, after: number): { from: Ymd; to: Ymd } {
  const utc = new Date().toISOString().slice(0, 10);
  return { from: addDays(utc, before), to: addDays(utc, after) };
}
