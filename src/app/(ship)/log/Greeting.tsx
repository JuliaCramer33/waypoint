"use client";

import { useEffect, useState } from "react";
import { useMember } from "@/components/shell/MemberContext";
import { QuickAddField } from "@/components/QuickAddField";
import Link from "next/link";
import { BellRing, Lock, Users } from "lucide-react";
import { lock } from "@/app/actions/airlock";
import { levelOf } from "@/lib/levels";
import styles from "./log.module.css";

function partOfDay(h: number) {
  if (h < 12) return "Morning";
  if (h < 17) return "Afternoon";
  return "Evening";
}

export function Greeting({ onDeck, xp = 0 }: { onDeck: number | null; xp?: number }) {
  const me = useMember();
  // Render the clock on the client so it uses the device's time zone.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);

  const date = now
    ?.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })
    .replace(",", " ·")
    .toUpperCase();
  const who = me.is_captain ? "Captain" : me.name;
  const { level, into } = levelOf(xp);

  return (
    <div className={styles.banner}>
      <div className={`dot-grid ${styles.dots}`} aria-hidden />
      <form action={lock} className={styles.tools}>
        <Link href="/alerts" className={styles.tool}>
          <BellRing size={18} strokeWidth={1.5} aria-hidden /> Alerts
        </Link>
        <Link href="/crew" className={styles.tool}>
          <Users size={18} strokeWidth={1.5} aria-hidden /> Crew
        </Link>
        <button className={styles.tool}>
          <Lock size={18} strokeWidth={1.5} aria-hidden /> Switch
        </button>
      </form>
      <div className={styles.copy}>
        <p className="t-label">{date ?? " "}</p>
        <h2 className="t-hero">{now ? `${partOfDay(now.getHours())}, ${who}` : `Hello, ${who}`}</h2>
        <p className={styles.sub}>
          {onDeck === null
            ? " "
            : onDeck === 0
              ? "Nothing on deck today. Clear skies."
              : `${onDeck} ${onDeck === 1 ? "thing" : "things"} on deck today.`}
        </p>
      </div>
      <div className={styles.level}>
        <div className={styles.levelRow}>
          <span className="t-label">Level {level}</span>
          <span className="t-label">{into} / 300 XP</span>
        </div>
        <div className={styles.bar} role="progressbar" aria-valuenow={into} aria-valuemin={0} aria-valuemax={300} aria-label="XP to next level">
          <span style={{ width: `${(into / 300) * 100}%` }} />
        </div>
      </div>
      <QuickAddField />
    </div>
  );
}
