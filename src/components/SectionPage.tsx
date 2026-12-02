"use client";

import { sectionFor } from "@/lib/sections";
import { useMember } from "./shell/MemberContext";
import styles from "./section.module.css";

/** Section header plus, until the section is built, a dot-grid empty state. */
export function SectionPage({ href, children }: { href: string; children?: React.ReactNode }) {
  const s = sectionFor(href);
  const me = useMember();
  return (
    <section data-crew={s.personal ? me.crew_color : undefined} className={styles.section}>
      <header className={styles.head}>
        <p className="t-label">{s.subtitle}</p>
        <h1 className="t-title">{s.name}</h1>
      </header>
      {children ?? (
        <div className={styles.empty}>
          <div className={`dot-grid ${styles.emptyDots}`} aria-hidden />
          <div className={styles.emptyInner}>
            <p className="t-heading">Under construction</p>
            <p className="t-small">This deck opens in build phase {s.phase}.</p>
          </div>
        </div>
      )}
    </section>
  );
}
