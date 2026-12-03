"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { addSupplyItem } from "@/app/actions/supply";
import { addDuty } from "@/app/actions/duties";
import { addAlert } from "@/app/actions/alerts";
import { useMember } from "./MemberContext";
import styles from "./shell.module.css";

const TARGETS = [
  { id: "supply", label: "Supply Run", ready: true },
  { id: "todo", label: "My to-do", ready: true },
  { id: "alert", label: "Ship's Alert", ready: true },
  { id: "note", label: "Note", ready: false },
] as const;
type Target = (typeof TARGETS)[number]["id"];

/** Floating quick add: one tap from anywhere, then type and press Enter. */
export function QuickAdd() {
  const me = useMember();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<Target>("supply");
  const [text, setText] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function submit() {
    const v = text.trim();
    if (!v || busy) return;
    setBusy(true);
    if (target === "alert") {
      // A quick reminder has no time yet; set one on Ship's Alerts to get a buzz.
      const res = await addAlert({ title: v, dueAt: null, forHousehold: false, repeat: "none", push: false, tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
      setBusy(false);
      if (res.ok) {
        setText("");
        setStatus(`${res.alert.title} added to Ship's Alerts. Open it to set a time.`);
      } else setStatus(res.error);
      input.current?.focus();
      return;
    }
    if (target === "todo") {
      // A quick to-do is yours, with no date; set a date or owner later in Duty Roster.
      const res = await addDuty({ kind: "todo", title: v, assigneeId: me.id });
      setBusy(false);
      if (res.ok) {
        setText("");
        setStatus(`${res.duty.title} added to your duties.`);
      } else setStatus(res.error);
      input.current?.focus();
      return;
    }
    const res = await addSupplyItem(v);
    setBusy(false);
    if (res.ok) {
      setText("");
      setStatus(res.existed ? `${res.item.name} is already on the list.` : `${res.item.name} added to Supply Run.`);
    } else {
      setStatus(res.error);
    }
    input.current?.focus();
  }

  return (
    <>
      <button
        className={styles.fab}
        onClick={() => {
          setStatus(null);
          setOpen(true);
        }}
        aria-label="Quick add"
      >
        <Plus size={28} strokeWidth={1.5} />
      </button>
      {open && (
        <div className={styles.scrim} onClick={() => setOpen(false)}>
          <form
            className={styles.sheet}
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
            role="dialog"
            aria-label="Quick add"
          >
            <div className={styles.sheetHead}>
              <p className="t-label">Quick add</p>
              <button type="button" className={styles.iconBtn} onClick={() => setOpen(false)} aria-label="Close">
                <X size={20} strokeWidth={1.5} />
              </button>
            </div>
            <div className={styles.chips} role="radiogroup" aria-label="Add to">
              {TARGETS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={target === t.id}
                  disabled={!t.ready}
                  className={styles.chip}
                  onClick={() => setTarget(t.id)}
                >
                  {t.label}
                  {!t.ready && <span className={styles.soon}>soon</span>}
                </button>
              ))}
            </div>
            <div className={styles.addRow}>
              <input
                ref={input}
                className="input"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={target === "todo" ? "Call the dentist…" : "Milk, eggs, coffee…"}
                aria-label={target === "todo" ? "New to-do" : "Add to Supply Run"}
                autoComplete="off"
                enterKeyHint="done"
                maxLength={120}
              />
              <button className="btn btn-primary" disabled={!text.trim() || busy}>Add</button>
            </div>
            <p className="t-small" role="status" aria-live="polite" style={{ margin: 0, minHeight: 20 }}>
              {status ?? " "}
            </p>
          </form>
        </div>
      )}
    </>
  );
}
