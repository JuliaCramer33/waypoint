"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Lock } from "lucide-react";
import { SECTIONS } from "@/lib/sections";
import { lock } from "@/app/actions/airlock";
import { useMember } from "./MemberContext";
import styles from "./shell.module.css";

export function Sidebar() {
  const path = usePathname();
  const me = useMember();
  return (
    <nav className={styles.sidebar} aria-label="Sections">
      <p className={styles.wordmark}>Waypoint</p>
      <ul>
        {SECTIONS.map(({ href, name, icon: Icon }) => (
          <li key={href}>
            <Link href={href} className={styles.navItem} aria-current={path.startsWith(href) ? "page" : undefined}>
              <Icon size={20} strokeWidth={1.5} aria-hidden />
              <span>{name}</span>
            </Link>
          </li>
        ))}
      </ul>
      <form action={lock} className={styles.sideFoot}>
        <span className={styles.me}>
          <span className={styles.meDot} style={{ background: `var(--crew-${me.crew_color})` }} aria-hidden />
          {me.name}
        </span>
        <button className={styles.iconBtn} aria-label="Switch profile">
          <Lock size={20} strokeWidth={1.5} />
        </button>
      </form>
    </nav>
  );
}
