"use client";

import { useState } from "react";
import { addSupplyItem } from "@/app/actions/supply";
import styles from "./quickAddField.module.css";

/** The desktop quick-add: the same Supply Run add, sitting in the greeting banner. */
export function QuickAddField() {
  const [text, setText] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <form
      className={styles.form}
      onSubmit={async (e) => {
        e.preventDefault();
        const v = text.trim();
        if (!v || busy) return;
        setBusy(true);
        const res = await addSupplyItem(v);
        setBusy(false);
        if (res.ok) setText("");
        setStatus(
          res.ok ? (res.existed ? `${res.item.name} is already on the list.` : `${res.item.name} added to Supply Run.`) : res.error
        );
      }}
    >
      <label className="t-label" htmlFor="deck-quick-add">Quick add to Supply Run</label>
      <div className={styles.row}>
        <input
          id="deck-quick-add"
          className="input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Milk, eggs, coffee…"
          autoComplete="off"
          maxLength={120}
        />
        <button className="btn btn-primary" disabled={!text.trim() || busy}>Add</button>
      </div>
      <p className="t-small" role="status" aria-live="polite">{status ?? " "}</p>
    </form>
  );
}
