"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { addCrewMember, type CrewFormState } from "@/app/actions/crew";
import { CREW_COLORS, type CrewColor, type CrewMember } from "@/lib/crew";
import { useMember } from "@/components/shell/MemberContext";
import styles from "./crew.module.css";

export function CrewRoster({ crew }: { crew: CrewMember[] }) {
  const me = useMember();
  const [state, action, pending] = useActionState<CrewFormState, FormData>(addCrewMember, {});
  const taken = new Set(crew.map((c) => c.crew_color));
  const firstFree = CREW_COLORS.find((c) => !taken.has(c)) ?? CREW_COLORS[0];
  const [adding, setAdding] = useState(false);
  const [color, setColor] = useState<CrewColor>(firstFree);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.added) {
      form.current?.reset();
      setAdding(false);
    }
  }, [state]);
  useEffect(() => setColor(firstFree), [firstFree]);

  return (
    <div className={styles.wrap}>
      <ul className={styles.list}>
        {crew.map((c) => (
          <li key={c.id} className={styles.member} data-crew={c.crew_color}>
            <span className={styles.avatar} aria-hidden>
              {c.name.slice(0, 1).toUpperCase()}
            </span>
            <span className={styles.who}>
              <span className={styles.name}>{c.name}</span>
              <span className={styles.sub}>{c.is_captain ? "Captain" : c.role === "adult" ? "Grown-up" : "Kid"}</span>
            </span>
          </li>
        ))}
      </ul>

      <p className={styles.status} role="status" aria-live="polite">
        {state.added ? `${state.added} is aboard. They can unlock with their PIN from the Airlock.` : ""}
      </p>

      {me.role === "adult" &&
        (adding ? (
          <form ref={form} action={action} className={styles.form} data-crew={color}>
            <h2 className="t-heading">Add crew member</h2>
            <label className={styles.field}>
              <span className="t-label">Name</span>
              <input className="input" name="name" maxLength={40} autoComplete="off" required />
            </label>
            <fieldset className={styles.field}>
              <legend className="t-label">Grown-up or kid</legend>
              <div className={styles.roles}>
                <label className={styles.role}>
                  <input type="radio" name="role" value="kid" defaultChecked /> <span>Kid</span>
                </label>
                <label className={styles.role}>
                  <input type="radio" name="role" value="adult" /> <span>Grown-up</span>
                </label>
              </div>
              <span className={styles.sub}>Kids see their own duties and sims, and can&apos;t change the dinner plan or other people&apos;s things.</span>
            </fieldset>
            <fieldset className={styles.field}>
              <legend className="t-label">Crew color</legend>
              <div className={styles.swatches}>
                {CREW_COLORS.map((c) => (
                  <label key={c} className={styles.swatch} style={{ background: `var(--crew-${c})` }}>
                    <input type="radio" name="color" value={c} checked={color === c} onChange={() => setColor(c)} />
                    <span className="visually-hidden">
                      {c}
                      {taken.has(c) ? " (already used)" : ""}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className={styles.row}>
              <label className={styles.field}>
                <span className="t-label">4-digit PIN</span>
                <input className="input" name="pin" inputMode="numeric" pattern="\d{4}" maxLength={4} type="password" autoComplete="new-password" required />
              </label>
              <label className={styles.field}>
                <span className="t-label">PIN again</span>
                <input className="input" name="pinConfirm" inputMode="numeric" pattern="\d{4}" maxLength={4} type="password" autoComplete="new-password" required />
              </label>
            </div>
            {state.error && (
              <p className={styles.error} role="alert">
                {state.error}
              </p>
            )}
            <div className={styles.foot}>
              <button type="button" className="btn btn-ghost" onClick={() => setAdding(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" disabled={pending}>
                {pending ? "Saving…" : "Bring aboard"}
              </button>
            </div>
          </form>
        ) : (
          <button type="button" className={`btn ${styles.addBtn}`} onClick={() => setAdding(true)}>
            <Plus size={18} aria-hidden /> Add crew member
          </button>
        ))}
    </div>
  );
}
