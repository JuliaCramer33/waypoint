"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { setItemChecked } from "@/app/actions/supply";
import { sortItems, type ListItem } from "@/lib/supply";
import { useLiveTable, type LiveEvent } from "@/lib/useLiveTable";
import styles from "./panel.module.css";

const SHOW = 8;

/** Compact, checkable Supply Run for the home screen and the deck. Live-synced. */
export function SupplyPanel({ initialItems, live = true }: { initialItems: ListItem[]; live?: boolean }) {
  const [items, setItems] = useState(initialItems);
  useEffect(() => setItems(initialItems), [initialItems]);

  useLiveTable<ListItem & { list?: string }>(
    "list_items",
    (e: LiveEvent<ListItem & { list?: string }>) => {
      if (e.type === "DELETE") setItems((cur) => cur.filter((i) => i.id !== e.id));
      else if (!e.row.list || e.row.list === "supply")
        setItems((cur) => [...cur.filter((i) => i.id !== e.row.id), e.row]);
    },
    live
  );

  const sorted = useMemo(() => sortItems(items).filter((i) => !i.checked), [items]);

  async function check(item: ListItem) {
    setItems((cur) => cur.map((i) => (i.id === item.id ? { ...i, checked: true, checked_at: new Date().toISOString() } : i)));
    const res = await setItemChecked(item.id, true);
    if (!res.ok) setItems((cur) => cur.map((i) => (i.id === item.id ? item : i)));
  }

  return (
    <div className={styles.body}>
      <p className={styles.readout}>
        <span className="t-readout">{sorted.length}</span> <span className="t-small">to get</span>
      </p>
      {sorted.length > 0 && (
        <ul className={styles.checks}>
          {sorted.slice(0, SHOW).map((i) => (
            <li key={i.id}>
              <button className={styles.check} onClick={() => check(i)} aria-label={`Check off ${i.name}`}>
                <span className={styles.box} aria-hidden>
                  <Check size={14} strokeWidth={2} className={styles.boxTick} />
                </span>
                {i.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <Link href="/supply" className={styles.link}>
        {sorted.length > SHOW ? `See all ${sorted.length}` : "Open Supply Run"}
      </Link>
    </div>
  );
}
