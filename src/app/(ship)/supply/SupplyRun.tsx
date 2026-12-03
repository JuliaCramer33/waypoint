"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Plus, Printer } from "lucide-react";
import {
  addSupplyItem,
  clearChecked,
  setItemChecked,
} from "@/app/actions/supply";
import { setItemPlace } from "@/app/actions/galley";
import {
  nextStore,
  SECTIONS,
  sectionOf,
  storeName,
  STORES,
  type StoreId,
} from "@/lib/galley";
import {
  sortItems,
  usualSuspects,
  type ListItem,
  type UsualItem,
} from "@/lib/supply";
import { useLiveTable, type LiveEvent } from "@/lib/useLiveTable";
import type { CrewColor } from "@/lib/crew";
import styles from "./supply.module.css";

type Crew = Record<string, { name: string; color: CrewColor }>;

export function SupplyRun({
  initialItems,
  initialUsual,
  crew,
  loadError,
  live = true,
}: {
  initialItems: ListItem[];
  initialUsual: UsualItem[];
  crew: Crew;
  loadError?: boolean;
  live?: boolean;
}) {
  const [items, setItems] = useState(initialItems);
  const [usual, setUsual] = useState(initialUsual);
  const [text, setText] = useState("");
  const [status, setStatus] = useState<string | null>(
    loadError ? "Couldn't load the list. Pull down to retry." : null,
  );
  const input = useRef<HTMLInputElement>(null);
  // Which store you're standing in. "all" shows everything with a store picker per item.
  const [at, setAt] = useState<StoreId | "all">("all");
  useEffect(() => {
    try {
      const v = localStorage.getItem("wp_store");
      if (v && STORES.some((x) => x.id === v)) setAt(v as StoreId);
    } catch {}
  }, []);
  function pickStore(v: StoreId | "all") {
    setAt(v);
    try {
      localStorage.setItem("wp_store", v);
    } catch {}
  }

  // A fresh server render (coming back to the app) replaces local state.
  useEffect(() => setItems(initialItems), [initialItems]);
  useEffect(() => setUsual(initialUsual), [initialUsual]);

  function upsert(row: ListItem) {
    setItems((cur) => [...cur.filter((i) => i.id !== row.id), row]);
  }

  function onLive(e: LiveEvent<ListItem & { list?: string }>) {
    if (e.type === "DELETE")
      setItems((cur) => cur.filter((i) => i.id !== e.id));
    else if (!e.row.list || e.row.list === "supply") upsert(e.row);
  }

  const sorted = useMemo(() => sortItems(items), [items]);
  const suspects = useMemo(() => usualSuspects(usual, items), [usual, items]);
  const checkedCount = items.filter((i) => i.checked).length;
  const waiting = items.length - checkedCount;

  async function add(name: string) {
    const clean = name.replace(/\s+/g, " ").trim();
    if (!clean) return;
    const already = items.find(
      (i) => !i.checked && i.name.toLowerCase() === clean.toLowerCase(),
    );
    if (already) {
      setStatus(`${already.name} is already on the list.`);
      return;
    }
    const tempId = `tmp-${Date.now()}`;
    const now = new Date().toISOString();
    setItems((cur) => [
      ...cur,
      {
        id: tempId,
        name: clean,
        checked: false,
        checked_at: null,
        created_at: now,
        created_by: null,
      },
    ]);
    setStatus(null);
    const res = await addSupplyItem(clean);
    setItems((cur) => cur.filter((i) => i.id !== tempId));
    if (!res.ok) {
      setStatus(res.error);
      return;
    }
    upsert(res.item);
    if (!res.existed) {
      setUsual((cur) => {
        const hit = cur.find(
          (u) => u.name.toLowerCase() === clean.toLowerCase(),
        );
        return hit
          ? cur.map((u) =>
              u === hit ? { ...u, times_added: u.times_added + 1 } : u,
            )
          : [...cur, { name: clean, times_added: 1 }];
      });
    }
    setStatus(
      res.existed
        ? `${res.item.name} is already on the list.`
        : `${res.item.name} added to Supply Run.`,
    );
  }

  async function toggle(item: ListItem) {
    if (item.id.startsWith("tmp-")) return;
    const checked = !item.checked;
    upsert({
      ...item,
      checked,
      checked_at: checked ? new Date().toISOString() : null,
    });
    const res = await setItemChecked(item.id, checked);
    if (!res.ok) {
      upsert(item);
      setStatus("Couldn't save. Check your connection and try again.");
    }
  }

  async function place(
    item: ListItem,
    store: StoreId | null,
    remember: boolean,
    msg?: string,
  ) {
    upsert({ ...item, store });
    const res = await setItemPlace(item.id, item.name, { store }, remember);
    if (!res.ok) {
      upsert(item);
      setStatus("Couldn't save. Check your connection and try again.");
    } else if (msg) setStatus(msg);
  }

  async function toggleHere(item: ListItem) {
    // Checking off something unassigned while in a store teaches the app where it's bought.
    if (at !== "all" && !item.checked && !item.store) place(item, at, true);
    toggle(item);
  }

  async function clear() {
    const before = items;
    setItems((cur) => cur.filter((i) => !i.checked));
    const res = await clearChecked();
    if (!res.ok) {
      setItems(before);
      setStatus("Couldn't clear. Check your connection and try again.");
    } else {
      setStatus(`Cleared ${res.count} ${res.count === 1 ? "item" : "items"}.`);
    }
  }

  const elsewhere =
    at === "all"
      ? 0
      : items.filter((i) => !i.checked && i.store && i.store !== at).length;
  const shownWaiting =
    at === "all"
      ? waiting
      : items.filter((i) => !i.checked && (i.store === at || !i.store)).length;

  function row(item: ListItem) {
    const who = item.created_by ? crew[item.created_by] : undefined;
    return (
      <li key={item.id} className={styles.item}>
        <button
          type="button"
          className={styles.row}
          data-checked={item.checked}
          aria-pressed={item.checked}
          onClick={() => toggleHere(item)}
        >
          <span className={styles.box} aria-hidden>
            {item.checked && <Check size={16} strokeWidth={2} />}
          </span>
          <span className={styles.nameWrap}>
            <span className={styles.name}>{item.name}</span>
            {(item.note || (at !== "all" && !item.store)) && (
              <span className={styles.note}>
                {[item.note, at !== "all" && !item.store ? "any store" : null]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            )}
          </span>
          {who && (
            <span
              className={styles.owner}
              style={{ background: `var(--crew-${who.color}-text)` }}
              title={`Added by ${who.name}`}
            >
              <span className="visually-hidden">Added by {who.name}</span>
            </span>
          )}
        </button>
        {!item.checked &&
          !item.id.startsWith("tmp-") &&
          (at === "all" ? (
            <select
              className={styles.storeSelect}
              aria-label={`Store for ${item.name}`}
              value={item.store ?? ""}
              onChange={(e) =>
                place(item, (e.target.value || null) as StoreId | null, true)
              }
            >
              <option value="">Any store</option>
              {STORES.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                </option>
              ))}
            </select>
          ) : (
            <button
              type="button"
              className={styles.notHere}
              onClick={() =>
                place(
                  item,
                  nextStore(at),
                  false,
                  `${item.name} moved to ${storeName(nextStore(at))}.`,
                )
              }
              aria-label={`Not here: move ${item.name} to ${storeName(nextStore(at))}`}
            >
              Not here <ArrowRight size={14} aria-hidden />
            </button>
          ))}
      </li>
    );
  }

  return (
    <div className={styles.wrap}>
      {live && <LiveSync onEvent={onLive} />}
      <form
        className={styles.addRow}
        onSubmit={(e) => {
          e.preventDefault();
          const v = text;
          setText("");
          add(v);
          input.current?.focus();
        }}
      >
        <label className="visually-hidden" htmlFor="supply-add">
          Add to Supply Run
        </label>
        <input
          id="supply-add"
          ref={input}
          className="input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Milk, eggs, coffee…"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={120}
        />
        <button className="btn btn-primary" disabled={!text.trim()}>
          Add
        </button>
      </form>

      {suspects.length > 0 && (
        <section aria-label="Usual suspects">
          <p className="t-label">Usual suspects</p>
          <div className={styles.chips}>
            {suspects.map((name) => (
              <button
                key={name}
                type="button"
                className={styles.chip}
                onClick={() => add(name)}
              >
                <Plus size={16} strokeWidth={1.5} aria-hidden />
                {name}
              </button>
            ))}
          </div>
        </section>
      )}

      <div className={styles.storeBar}>
        <div
          className={styles.stores}
          role="radiogroup"
          aria-label="I'm shopping at"
        >
          {(
            [["all", "All stores"], ...STORES.map((x) => [x.id, x.name])] as [
              StoreId | "all",
              string,
            ][]
          ).map(([id, name]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={at === id}
              className={styles.storeChip}
              onClick={() => pickStore(id)}
            >
              {id === "all" ? name : `At ${name}`}
            </button>
          ))}
        </div>
      </div>
      <p className={styles.status} role="status" aria-live="polite">
        {status ?? " "}
      </p>

      {items.length === 0 ? (
        <div className={styles.empty}>
          <div className={`dot-grid ${styles.emptyDots}`} aria-hidden />
          <div className={styles.emptyInner}>
            <p className="t-heading">Supply run complete</p>
            <p className="t-small">Nothing on the list. Add something above.</p>
          </div>
        </div>
      ) : (
        <section
          aria-label="Shopping list"
          className={`card ${styles.listCard}`}
        >
          <div className={styles.listHead}>
            <span className="t-label">
              {shownWaiting} {at !== "all" ? `at ${storeName(at)}` : "to get"}
            </span>
            <span className={styles.headActions}>
              <Link
                href="/supply/print"
                className={styles.print}
                target="_blank"
              >
                <Printer size={16} aria-hidden /> Print
              </Link>
              {checkedCount > 0 && (
                <button type="button" className={styles.clear} onClick={clear}>
                  Clear ({checkedCount})
                </button>
              )}
            </span>
          </div>
          {at === "all" ? (
            <ul className={styles.list}>{sorted.map((item) => row(item))}</ul>
          ) : (
            <>
              {SECTIONS.map((sec) => {
                const here = sorted.filter(
                  (i) =>
                    !i.checked &&
                    (i.store === at || !i.store) &&
                    sectionOf(i) === sec,
                );
                if (!here.length) return null;
                return (
                  <div key={sec}>
                    <p className={`t-label ${styles.section}`}>{sec}</p>
                    <ul className={styles.list}>
                      {here.map((item) => row(item))}
                    </ul>
                  </div>
                );
              })}
              {sorted.some(
                (i) => i.checked && (i.store === at || !i.store),
              ) && (
                <div>
                  <p className={`t-label ${styles.section}`}>In the cart</p>
                  <ul className={styles.list}>
                    {sorted
                      .filter((i) => i.checked && (i.store === at || !i.store))
                      .map((item) => row(item))}
                  </ul>
                </div>
              )}
              {elsewhere > 0 && (
                <p className={styles.elsewhere}>
                  {elsewhere} more {elsewhere === 1 ? "item is" : "items are"}{" "}
                  for other stores.
                </p>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}

function LiveSync({
  onEvent,
}: {
  onEvent: (e: LiveEvent<ListItem & { list?: string }>) => void;
}) {
  useLiveTable("list_items", onEvent);
  return null;
}
