"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, Check, Plus, Repeat as RepeatIcon, Trash2 } from "lucide-react";
import { addAlert, completeAlert, deleteAlert, loadAlerts } from "@/app/actions/alerts";
import { REPEAT_LABEL, repeatLabelOf, type Alert, type Repeat } from "@/lib/alerts";
import { addDays, dayLabel, timeLabel, todayYmd, ymd, type Ymd } from "@/lib/dates";
import { useLiveTable } from "@/lib/useLiveTable";
import type { CrewMap } from "@/lib/agenda";
import { useMember } from "@/components/shell/MemberContext";
import styles from "./alerts.module.css";

export function AlertsBoard({ initial, crew, live = true }: { initial: Alert[]; crew: CrewMap; live?: boolean }) {
  const me = useMember();
  const [alerts, setAlerts] = useState(initial);
  const [today, setToday] = useState<Ymd | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  useEffect(() => setAlerts(initial), [initial]);
  useEffect(() => setToday(todayYmd()), []);

  const refetch = useCallback(async () => {
    const r = await loadAlerts();
    if (r.ok) setAlerts(r.alerts);
  }, []);
  useLiveTable("alerts", refetch, live);

  if (!today) return <div className={styles.wrap} aria-busy="true" />;
  const now = Date.now();
  const open = alerts.filter((a) => !a.done_at);
  const dayOf = (a: Alert) => (a.due_at ? ymd(new Date(a.due_at)) : null);
  const overdue = open.filter((a) => a.due_at && Date.parse(a.due_at) < now && dayOf(a)! < today);
  const todays = open.filter((a) => dayOf(a) === today);
  const later = open.filter((a) => a.due_at && dayOf(a)! > today);
  const anytime = open.filter((a) => !a.due_at);
  const done = alerts.filter((a) => a.done_at);

  async function toggle(a: Alert) {
    const before = alerts;
    if (!a.done_at && !a.repeat_rule) setAlerts((cur) => cur.map((x) => (x.id === a.id ? { ...x, done_at: new Date().toISOString() } : x)));
    if (a.done_at) setAlerts((cur) => cur.map((x) => (x.id === a.id ? { ...x, done_at: null } : x)));
    const r = await completeAlert(a.id, !a.done_at);
    if (!r.ok) {
      setAlerts(before);
      setStatus("Couldn't save. Try again.");
      return;
    }
    if (r.nextAt) {
      setAlerts((cur) => cur.map((x) => (x.id === a.id ? { ...x, due_at: r.nextAt! } : x)));
      setStatus(`Done. Next one: ${dayLabel(ymd(new Date(r.nextAt)), today!)}, ${timeLabel(r.nextAt)}.`);
    } else setStatus(null);
  }

  async function remove(a: Alert) {
    if (!confirm(`Delete "${a.title}"?`)) return;
    const r = await deleteAlert(a.id);
    if (r.ok) setAlerts((cur) => cur.filter((x) => x.id !== a.id));
    else setStatus("Couldn't delete that.");
  }

  function row(a: Alert) {
    const when = a.due_at ? `${dayLabel(dayOf(a)!, today!)}, ${timeLabel(a.due_at)}` : "No time set";
    const whose = a.owner_id ? (a.owner_id === me.id ? "Mine" : (crew[a.owner_id]?.name ?? "Crew")) : "Everyone";
    const late = !a.done_at && a.due_at && Date.parse(a.due_at) < now;
    return (
      <li
        key={a.id}
        className={styles.row}
        data-done={Boolean(a.done_at) || undefined}
        style={{ ["--stripe" as string]: a.owner_id ? `var(--crew-${crew[a.owner_id]?.color ?? "violet"}-text)` : "var(--ship-text)" }}
      >
        <button type="button" className={styles.check} aria-pressed={Boolean(a.done_at)} aria-label={`${a.done_at ? "Not done" : "Done"}: ${a.title}`} onClick={() => toggle(a)}>
          <span className={styles.box} aria-hidden>
            {a.done_at && <Check size={16} />}
          </span>
        </button>
        <span className={styles.text}>
          <span className={styles.title}>{a.title}</span>
          <span className={styles.sub}>
            {late && <span className={styles.overdue}>Overdue</span>}
            {when} · {whose}
            {a.repeat_rule && (
              <>
                {" "}
                · <RepeatIcon size={12} aria-hidden /> {repeatLabelOf(a.repeat_rule)}
              </>
            )}
            {a.push && a.due_at && (
              <>
                {" "}
                · <Bell size={12} aria-label="Buzzes" />
              </>
            )}
          </span>
        </span>
        <button type="button" className={styles.iconBtn} aria-label={`Delete ${a.title}`} onClick={() => remove(a)}>
          <Trash2 size={18} aria-hidden />
        </button>
      </li>
    );
  }

  const group = (label: string, list: Alert[]) =>
    list.length > 0 && (
      <section className={styles.group} aria-label={label}>
        <h2 className="t-label">{label}</h2>
        <ul className={styles.list}>{list.map(row)}</ul>
      </section>
    );

  return (
    <div className={styles.wrap}>
      <div className={styles.toolbar}>
        <button type="button" className="btn btn-primary" onClick={() => setAdding(!adding)} aria-expanded={adding}>
          <Plus size={18} aria-hidden /> New reminder
        </button>
      </div>
      {adding && (
        <AddAlert
          today={today}
          onCancel={() => setAdding(false)}
          onAdded={(a) => {
            setAlerts((cur) => [...cur, a]);
            setAdding(false);
            setStatus(`${a.title} saved.`);
          }}
        />
      )}
      <p className={styles.status} role="status" aria-live="polite">
        {status ?? ""}
      </p>
      {open.length === 0 ? (
        <div className={styles.empty}>
          <div className={`dot-grid ${styles.emptyDots}`} aria-hidden />
          <div className={styles.emptyInner}>
            <p className="t-heading">No alerts. All quiet on deck.</p>
            <p className="t-small">Add a reminder, or use the + button anywhere.</p>
          </div>
        </div>
      ) : (
        <>
          {group("Overdue", overdue)}
          {group("Today", todays)}
          {group("Coming up", later)}
          {group("No time set", anytime)}
        </>
      )}
      {done.length > 0 && (
        <details className={styles.more}>
          <summary>Done this week ({done.length})</summary>
          <ul className={styles.list}>{done.map(row)}</ul>
        </details>
      )}
    </div>
  );
}

function AddAlert({ today, onAdded, onCancel }: { today: Ymd; onAdded: (a: Alert) => void; onCancel: () => void }) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState<string>(today);
  const [time, setTime] = useState("09:00");
  const [repeat, setRepeat] = useState<Repeat>("none");
  const [everyone, setEveryone] = useState(false);
  const [push, setPush] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  return (
    <form
      className={styles.form}
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        const due = date ? new Date(`${date}T${time || "09:00"}:00`) : null;
        const r = await addAlert({
          title,
          dueAt: due ? due.toISOString() : null,
          forHousehold: everyone,
          repeat,
          push,
          tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
        setSaving(false);
        if (r.ok) onAdded(r.alert);
        else setError(r.error);
      }}
    >
      <label className={styles.field}>
        <span className="t-label">Reminder</span>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder="Refill prescription" required autoFocus />
      </label>
      <div className={styles.quick}>
        {[
          ["Today", today],
          ["Tomorrow", addDays(today, 1)],
          ["No date", ""],
        ].map(([label, v]) => (
          <button key={label} type="button" className={styles.chip} aria-pressed={date === v} onClick={() => setDate(v)}>
            {label}
          </button>
        ))}
      </div>
      {date && (
        <div className={styles.fieldRow}>
          <label className={styles.field}>
            <span className="t-label">Date</span>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className={styles.field}>
            <span className="t-label">Time</span>
            <input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
          <label className={styles.field}>
            <span className="t-label">Repeat</span>
            <select className="input" value={repeat} onChange={(e) => setRepeat(e.target.value as Repeat)}>
              {(Object.keys(REPEAT_LABEL) as Repeat[]).map((r) => (
                <option key={r} value={r}>
                  {REPEAT_LABEL[r]}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <div className={styles.seg} role="radiogroup" aria-label="Who it's for">
        <button type="button" role="radio" aria-checked={!everyone} onClick={() => setEveryone(false)}>
          Just me
        </button>
        <button type="button" role="radio" aria-checked={everyone} onClick={() => setEveryone(true)}>
          Everyone
        </button>
      </div>
      {date && (
        <label className={styles.switch}>
          <input type="checkbox" checked={push} onChange={(e) => setPush(e.target.checked)} />
          <span>Buzz {everyone ? "everyone's phones" : "my phone"} when it&apos;s due</span>
        </label>
      )}
      <div className={styles.formFoot}>
        {error ? <p className={styles.error}>{error}</p> : <span />}
        <div className={styles.actions}>
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Cancel
          </button>
          <button className="btn btn-primary" disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </form>
  );
}
