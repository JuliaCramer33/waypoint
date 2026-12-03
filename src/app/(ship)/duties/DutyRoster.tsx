"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Plus, Trash2, X } from "lucide-react";
import { addDuty, deleteDuty, loadRoster, type NewDuty } from "@/app/actions/duties";
import { setItemDone } from "@/app/actions/agenda";
import { ownerColor, type CrewMap } from "@/lib/agenda";
import { addDays, dayLabel, todayYmd, type Ymd } from "@/lib/dates";
import {
  choreOn,
  DUTY_KIND_LABEL,
  dutyTitle,
  repeatLabel,
  WEEKDAYS,
  type Duty,
  type DutyKind,
  type DutyLog,
} from "@/lib/duties";
import { useLiveTable } from "@/lib/useLiveTable";
import { useMember } from "@/components/shell/MemberContext";
import styles from "./duties.module.css";

type Roster = { ok: boolean; duties: Duty[]; logs: DutyLog[] };
const SUBJECTS = ["Math", "Reading", "Spelling", "Writing", "Science", "Social studies", "Music", "Art"];

export function DutyRoster({ initial, crew, live = true }: { initial: Roster; crew: CrewMap; live?: boolean }) {
  const me = useMember();
  const adult = me.role === "adult";
  const [roster, setRoster] = useState(initial);
  const [today, setToday] = useState<Ymd | null>(null);
  const [mine, setMine] = useState(!adult);
  const [adding, setAdding] = useState(false);
  const [status, setStatus] = useState<string | null>(initial.ok ? null : "Couldn't load everything. Showing what arrived.");

  useEffect(() => setRoster(initial), [initial]);
  useEffect(() => setToday(todayYmd()), []);

  const refetch = useCallback(async () => {
    const r = await loadRoster();
    if (r.ok) setRoster(r);
  }, []);
  useLiveTable("duties", refetch, live);
  useLiveTable("duty_logs", refetch, live);

  const canCheck = (d: Duty) => adult || d.assignee_id === null || d.assignee_id === me.id;
  const canDelete = (d: Duty) => adult || d.assignee_id === me.id || d.created_by === me.id;
  const whose = (d: Duty) => (d.assignee_id ? (crew[d.assignee_id]?.name ?? "Crew") : "Everyone");

  const doneToday = useMemo(
    () => new Set(roster.logs.filter((l) => l.on_date === today).map((l) => l.duty_id)),
    [roster.logs, today]
  );

  const shown = roster.duties.filter((d) => !mine || d.assignee_id === me.id || d.assignee_id === null);
  const open = shown.filter((d) => d.kind !== "chore" && !d.done_at);
  const overdue = today ? open.filter((d) => d.due_on && d.due_on < today) : [];
  const dueToday = today ? open.filter((d) => d.due_on === today) : [];
  const upcoming = today ? open.filter((d) => d.due_on && d.due_on > today) : [];
  const anytime = open.filter((d) => !d.due_on);
  const chores = shown.filter((d) => d.kind === "chore");
  const choresToday = today ? chores.filter((d) => choreOn(d, today)) : [];
  const finished = shown
    .filter((d) => d.kind !== "chore" && d.done_at)
    .sort((a, b) => (b.done_at ?? "").localeCompare(a.done_at ?? ""));

  async function toggle(d: Duty) {
    if (!today) return;
    const isChore = d.kind === "chore";
    const wasDone = isChore ? doneToday.has(d.id) : Boolean(d.done_at);
    // Optimistic.
    setRoster((r) =>
      isChore
        ? {
            ...r,
            logs: wasDone
              ? r.logs.filter((l) => !(l.duty_id === d.id && l.on_date === today))
              : [...r.logs, { duty_id: d.id, on_date: today, member_id: d.assignee_id ?? me.id, xp: d.xp }],
          }
        : { ...r, duties: r.duties.map((x) => (x.id === d.id ? { ...x, done_at: wasDone ? null : new Date().toISOString() } : x)) }
    );
    const res = await setItemDone(isChore ? `duty:${d.id}:${today}` : `duty:${d.id}`, !wasDone);
    if (!res.ok) {
      setStatus("Couldn't save that. Try again.");
      refetch();
    } else {
      setStatus(!wasDone ? (res.xp ? `${d.title}: done. +${res.xp} XP.` : `${dutyTitle(d)}: done.`) : null);
    }
  }

  async function remove(d: Duty) {
    if (!window.confirm(`Delete "${dutyTitle(d)}"?`)) return;
    setRoster((r) => ({ ...r, duties: r.duties.filter((x) => x.id !== d.id) }));
    const res = await deleteDuty(d.id);
    if (!res.ok) {
      setStatus("Couldn't delete that. Try again.");
      refetch();
    } else setStatus(`Deleted ${dutyTitle(d)}.`);
  }

  // Plain render helpers (not components) so rows keep focus across re-renders.
  function row(d: Duty, sub: string) {
    const done = d.kind === "chore" ? doneToday.has(d.id) : Boolean(d.done_at);
    const late = !done && today && d.kind !== "chore" && d.due_on && d.due_on < today;
    return (
      <li key={d.id} className={`${styles.row} ${done ? styles.done : ""}`} style={{ "--stripe": ownerColor(d.assignee_id, crew) } as React.CSSProperties}>
        {canCheck(d) ? (
          <button
            className={styles.check}
            onClick={() => toggle(d)}
            aria-pressed={done}
            aria-label={done ? `Mark ${dutyTitle(d)} not done` : `Mark ${dutyTitle(d)} done`}
          >
            <span className={styles.box} aria-hidden>
              {done && <Check size={16} strokeWidth={2} />}
            </span>
          </button>
        ) : (
          <span className={styles.checkSpacer} aria-hidden />
        )}
        <span className={styles.text}>
          <span className={styles.title}>
            {late && <span className={styles.overdue}>Overdue</span>}
            {dutyTitle(d)}
          </span>
          <span className={styles.sub}>{sub}</span>
          {d.notes && <span className={styles.sub}>{d.notes}</span>}
        </span>
        {canDelete(d) && (
          <button className={styles.iconBtn} onClick={() => remove(d)} aria-label={`Delete ${dutyTitle(d)}`}>
            <Trash2 size={18} strokeWidth={1.5} />
          </button>
        )}
      </li>
    );
  }

  const dueSub = (d: Duty) =>
    [whose(d), DUTY_KIND_LABEL[d.kind], d.due_on ? `Due ${dayLabel(d.due_on, today ?? undefined)}` : null]
      .filter(Boolean)
      .join(" · ");
  const choreSub = (d: Duty) => [whose(d), repeatLabel(d.repeat_days), d.xp ? `+${d.xp} XP` : null].filter(Boolean).join(" · ");

  const group = (title: string, items: Duty[], sub: (d: Duty) => string) =>
    items.length ? (
      <section className={styles.group} aria-label={title}>
        <h2 className="t-label">{title}</h2>
        <ul className={styles.list}>
          {items.map((d) => row(d, sub(d)))}
        </ul>
      </section>
    ) : null;

  const nothing = !overdue.length && !dueToday.length && !choresToday.length && !upcoming.length && !anytime.length;

  return (
    <div className={styles.wrap}>
      <div className={styles.toolbar}>
        <div className={styles.seg} role="group" aria-label="Show">
          <button aria-pressed={mine} onClick={() => setMine(true)}>
            Mine
          </button>
          <button aria-pressed={!mine} onClick={() => setMine(false)}>
            Everyone&apos;s
          </button>
        </div>
        {!adding && (
          <button className="btn btn-primary" onClick={() => setAdding(true)}>
            <Plus size={18} aria-hidden /> Add a duty
          </button>
        )}
      </div>

      {adding && (
        <AddDuty
          crew={crew}
          adult={adult}
          meId={me.id}
          today={today}
          onClose={() => setAdding(false)}
          onAdded={(d) => {
            setRoster((r) => ({ ...r, duties: [d, ...r.duties.filter((x) => x.id !== d.id)] }));
            setStatus(`Added ${dutyTitle(d)}.`);
          }}
        />
      )}

      <p className="t-small" role="status" aria-live="polite">
        {status ?? " "}
      </p>

      {nothing ? (
        <div className={styles.empty}>
          <div className={`dot-grid ${styles.emptyDots}`} aria-hidden />
          <div className={styles.emptyInner}>
            <p className="t-heading">All duties clear</p>
            <p className="t-small">Nothing waiting{mine ? " for you" : ""}. Add a to-do, a chore or homework above.</p>
          </div>
        </div>
      ) : (
        <>
          {group("Overdue", overdue, dueSub)}
          {group("Today", dueToday, dueSub)}
          {group("Today's chores", choresToday, choreSub)}
          {group("Coming up", upcoming, dueSub)}
          {group("Anytime", anytime, dueSub)}
        </>
      )}

      {chores.length > choresToday.length && (
        <details className={styles.more}>
          <summary>All chores ({chores.length})</summary>
          <ul className={styles.list}>
            {chores.map((d) => row(d, choreSub(d)))}
          </ul>
        </details>
      )}
      {finished.length > 0 && (
        <details className={styles.more}>
          <summary>Done lately ({finished.length})</summary>
          <ul className={styles.list}>
            {finished.map((d) => row(d, dueSub(d)))}
          </ul>
        </details>
      )}
    </div>
  );
}

function AddDuty({
  crew,
  adult,
  meId,
  today,
  onClose,
  onAdded,
}: {
  crew: CrewMap;
  adult: boolean;
  meId: string;
  today: Ymd | null;
  onClose: () => void;
  onAdded: (d: Duty) => void;
}) {
  const [kind, setKind] = useState<DutyKind>("todo");
  const [title, setTitle] = useState("");
  const [who, setWho] = useState<string>(adult ? "" : meId); // "" = everyone
  const [due, setDue] = useState("");
  const [days, setDays] = useState<number[]>([]);
  const [xp, setXp] = useState(10);
  const [subject, setSubject] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Kids can only give duties to themselves or the whole household.
  const people = Object.entries(crew).filter(([id]) => adult || id === meId);

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const input: NewDuty = {
      kind,
      title,
      assigneeId: who || null,
      dueOn: due || null,
      repeatDays: days,
      subject,
      notes,
      xp,
    };
    const res = await addDuty(input);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onAdded(res.duty);
    setTitle("");
    setNotes("");
    setDue("");
  }

  return (
    <form
      className={`card ${styles.form}`}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      aria-label="Add a duty"
    >
      <div className={styles.formHead}>
        <div className={styles.seg} role="radiogroup" aria-label="Kind">
          {(Object.keys(DUTY_KIND_LABEL) as DutyKind[]).map((k) => (
            <button type="button" key={k} role="radio" aria-checked={kind === k} onClick={() => setKind(k)}>
              {DUTY_KIND_LABEL[k]}
            </button>
          ))}
        </div>
        <button type="button" className={styles.iconBtn} onClick={onClose} aria-label="Close">
          <X size={20} />
        </button>
      </div>

      <label className={styles.field}>
        <span className="t-label">{kind === "homework" ? "Assignment" : kind === "chore" ? "Chore" : "What needs doing"}</span>
        <input
          className="input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={kind === "homework" ? "Worksheet page 42" : kind === "chore" ? "Feed the cat" : "Take the TV to electronics recycling"}
          maxLength={160}
          autoFocus
        />
      </label>

      {kind === "homework" && (
        <label className={styles.field}>
          <span className="t-label">Subject</span>
          <input className="input" list="duty-subjects" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Math" maxLength={60} />
          <datalist id="duty-subjects">
            {SUBJECTS.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>
      )}

      <div className={styles.fieldRow}>
        <label className={styles.field}>
          <span className="t-label">Who</span>
          <select className="input" value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">Everyone</option>
            {people.map(([id, m]) => (
              <option key={id} value={id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>

        {kind === "chore" ? (
          <label className={styles.field}>
            <span className="t-label">XP each time</span>
            <input className="input" type="number" min={0} max={500} step={5} value={xp} onChange={(e) => setXp(Number(e.target.value))} />
          </label>
        ) : (
          <label className={styles.field}>
            <span className="t-label">Due (optional)</span>
            <input className="input" type="date" value={due} min={today ?? undefined} onChange={(e) => setDue(e.target.value)} />
          </label>
        )}
      </div>

      {kind !== "chore" && today && (
        <div className={styles.quick} role="group" aria-label="Quick due dates">
          {[
            ["Today", today],
            ["Tomorrow", addDays(today, 1)],
            ["In a week", addDays(today, 7)],
          ].map(([label, d]) => (
            <button type="button" key={label} className={styles.chip} aria-pressed={due === d} onClick={() => setDue(due === d ? "" : d)}>
              {label}
            </button>
          ))}
        </div>
      )}

      {kind === "chore" && (
        <fieldset className={styles.days}>
          <legend className="t-label">Which days ({repeatLabel(days)})</legend>
          {WEEKDAYS.map((name, i) => (
            <button
              type="button"
              key={name}
              className={styles.chip}
              aria-pressed={days.includes(i)}
              onClick={() => setDays((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]))}
            >
              {name}
            </button>
          ))}
        </fieldset>
      )}

      <label className={styles.field}>
        <span className="t-label">Notes (optional)</span>
        <textarea className={`input ${styles.notes}`} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} rows={2} />
      </label>

      <div className={styles.formFoot}>
        <p className={styles.error} role="alert">
          {error ?? ""}
        </p>
        <button className="btn btn-primary" disabled={!title.trim() || busy}>
          {busy ? "Adding…" : "Add"}
        </button>
      </div>
    </form>
  );
}
