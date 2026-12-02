"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import styles from "./shell.module.css";

const TARGETS = [
  { id: "supply", label: "Supply Run" },
  { id: "alert", label: "Ship's Alert" },
  { id: "note", label: "Note" },
] as const;

/** Floating quick-add. Phase 1 is the sheet itself; phase 2 wires it to Supply Run. */
export function QuickAdd() {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<(typeof TARGETS)[number]["id"]>("supply");
  const [text, setText] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) input.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button className={styles.fab} onClick={() => setOpen(true)} aria-label="Quick add">
        <Plus size={28} strokeWidth={1.5} />
      </button>
      {open && (
        <div className={styles.scrim} onClick={() => setOpen(false)}>
          <form
            className={styles.sheet}
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              if (!text.trim()) return;
              setNote("Quick add goes live with Supply Run in phase 2.");
              setText("");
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
                  className={styles.chip}
                  onClick={() => setTarget(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className={styles.addRow}>
              <input
                ref={input}
                className="input"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={target === "supply" ? "Milk, eggs, coffee…" : "What should I remember?"}
                enterKeyHint="done"
              />
              <button className="btn btn-primary">Add</button>
            </div>
            {note && <p className="t-small" role="status">{note}</p>}
          </form>
        </div>
      )}
    </>
  );
}
