"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SECTIONS } from "@/lib/sections";
import styles from "./shell.module.css";

export function TabBar() {
  const path = usePathname();
  return (
    <nav className={styles.tabbar} aria-label="Sections">
      {SECTIONS.filter((s) => s.tab).map(({ href, tab, icon: Icon }) => (
        <Link key={href} href={href} className={styles.tab} aria-current={path.startsWith(href) ? "page" : undefined}>
          <Icon size={24} strokeWidth={1.5} aria-hidden />
          <span>{tab}</span>
        </Link>
      ))}
    </nav>
  );
}
