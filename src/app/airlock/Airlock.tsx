"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Delete } from "lucide-react";
import { unlock } from "@/app/actions/airlock";
import type { CrewMember } from "@/lib/crew";
import styles from "./airlock.module.css";

export function Airlock({
  crew,
  initialMemberId,
  counter = false,
}: {
  crew: CrewMember[];
  initialMemberId?: string;
  counter?: boolean;
}) {
  const router = useRouter();
  const [picked, setPicked] = useState<CrewMember | null>(
    crew.find((m) => m.id === initialMemberId) ?? (crew.length === 1 ? crew[0] : null)
  );
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [lockedFor, setLockedFor] = useState(0);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (lockedFor <= 0) return;
    const t = setTimeout(() => setLockedFor((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [lockedFor]);

  function press(d: string) {
    if (pending || lockedFor > 0 || !picked) return;
    setError(null);
    const next = (pin + d).slice(0, 4);
    setPin(next);
    if (next.length === 4) {
      start(async () => {
        const res = await unlock(picked.id, next);
        if (res.ok) {
          router.replace("/log");
          router.refresh();
        } else {
          setPin("");
          setError(res.error);
          if (res.lockedFor) setLockedFor(res.lockedFor);
        }
      });
    }
  }

  // Physical keyboards work too.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") setPin((p) => p.slice(0, -1));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <main className={styles.page} data-crew={picked?.crew_color}>
      <header className={styles.head}>
        <p className="t-label">Airlock · Enter PIN</p>
        <h1 className="t-hero">{picked ? `Welcome back, ${picked.name}` : "Who's coming aboard?"}</h1>
      </header>
      {counter && (
        <Link href="/bridge" className={styles.back}>
          Back to the Bridge
        </Link>
      )}

      <ul className={styles.crew} aria-label="Crew">
        {crew.map((m) => (
          <li key={m.id}>
            <button
              className={styles.avatar}
              data-active={picked?.id === m.id}
              style={{ ["--c" as string]: `var(--crew-${m.crew_color})` }}
              onClick={() => {
                setPicked(m);
                setPin("");
                setError(null);
              }}
              aria-pressed={picked?.id === m.id}
            >
              <span className={styles.initial}>{m.name.slice(0, 1).toUpperCase()}</span>
              <span className={styles.name}>{m.name}</span>
            </button>
          </li>
        ))}
      </ul>

      {picked && (
        <section className={styles.pad} aria-label={`PIN for ${picked.name}`}>
          <div className={styles.dots} aria-live="polite" aria-label={`${pin.length} of 4 digits entered`}>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={styles.dot} data-filled={i < pin.length} />
            ))}
          </div>
          <p className={styles.status} role="status">
            {lockedFor > 0 ? `Too many tries. Wait ${lockedFor} seconds.` : error ?? (pending ? "Opening the hatch…" : " ")}
          </p>
          <div className={styles.keys}>
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
              <button key={d} className={styles.key} onClick={() => press(d)} disabled={lockedFor > 0}>
                {d}
              </button>
            ))}
            <span />
            <button className={styles.key} onClick={() => press("0")} disabled={lockedFor > 0}>0</button>
            <button className={styles.key} onClick={() => setPin((p) => p.slice(0, -1))} aria-label="Delete digit">
              <Delete size={24} strokeWidth={1.5} />
            </button>
          </div>
        </section>
      )}
    </main>
  );
}
