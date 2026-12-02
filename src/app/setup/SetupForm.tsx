"use client";

import { useActionState, useState } from "react";
import { setupHousehold, joinHousehold, type FormState } from "@/app/actions/household";
import { CREW_COLORS, type CrewColor } from "@/lib/crew";
import styles from "./setup.module.css";

export function SetupForm({ mode }: { mode: "create" | "join" }) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    mode === "create" ? setupHousehold : joinHousehold,
    {}
  );
  const [color, setColor] = useState<CrewColor>("violet");

  if (mode === "join") {
    return (
      <form action={action} className={`card ${styles.form}`}>
        <label className={styles.field}>
          <span className="t-label">Household passcode</span>
          <input className="input" name="passcode" type="password" autoComplete="off" required />
        </label>
        <label className={styles.check}>
          <input type="checkbox" name="shared" />
          <span>This is a shared device (the counter tablet). Profiles lock after an hour.</span>
        </label>
        {state.error && <p className={styles.error} role="alert">{state.error}</p>}
        <button className="btn btn-primary" disabled={pending}>{pending ? "Joining…" : "Join"}</button>
      </form>
    );
  }

  return (
    <form action={action} className={styles.form} data-crew={color}>
      <section className={`card ${styles.group}`}>
        <h2 className="t-title">Household</h2>
        <label className={styles.field}>
          <span className="t-label">Household name</span>
          <input className="input" name="household" placeholder="The Cramers" required />
        </label>
        <label className={styles.field}>
          <span className="t-label">Household passcode</span>
          <input className="input" name="passcode" type="password" minLength={6} autoComplete="new-password" required />
          <span className="t-small">Used to add new devices and reset PINs. At least 6 characters.</span>
        </label>
      </section>

      <section className={`card ${styles.group}`}>
        <h2 className="t-title">Captain</h2>
        <label className={styles.field}>
          <span className="t-label">Your name</span>
          <input className="input" name="name" autoComplete="given-name" required />
        </label>
        <fieldset className={styles.field}>
          <legend className="t-label">Crew color</legend>
          <div className={styles.swatches}>
            {CREW_COLORS.map((c) => (
              <label key={c} className={styles.swatch} style={{ background: `var(--crew-${c})` }}>
                <input type="radio" name="color" value={c} checked={color === c} onChange={() => setColor(c)} />
                <span className="visually-hidden">{c}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className={styles.row}>
          <label className={styles.field}>
            <span className="t-label">4-digit PIN</span>
            <input className="input" name="pin" inputMode="numeric" pattern="\d{4}" maxLength={4} type="password" required />
          </label>
          <label className={styles.field}>
            <span className="t-label">PIN again</span>
            <input className="input" name="pinConfirm" inputMode="numeric" pattern="\d{4}" maxLength={4} type="password" required />
          </label>
        </div>
      </section>

      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      <button className="btn btn-primary" disabled={pending}>{pending ? "Setting up…" : "Save and come aboard"}</button>
    </form>
  );
}
