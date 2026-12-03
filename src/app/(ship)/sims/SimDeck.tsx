"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ExternalLink, Pencil, Play, Plus, Trash2, X } from "lucide-react";
import { addStarterSims, completeSim, deleteSim, planDay, saveSim, undoSim, type SimInput } from "@/app/actions/sims";
import { addDays, dayLabel, fromYmd, startOfWeek, todayYmd, weekdayShort, type Ymd } from "@/lib/dates";
import { levelOf } from "@/lib/levels";
import {
  CATEGORY_LABEL,
  cheerFor,
  IMPACT_LABEL,
  moveLine,
  streak,
  type Move,
  type PlanDay,
  type Sim,
  type SimCategory,
  type SimLog,
} from "@/lib/sims";
import styles from "./sims.module.css";

type Data = { ok: boolean; sims: Sim[]; plan: PlanDay[]; logs: SimLog[] };
const CATEGORIES = Object.keys(CATEGORY_LABEL) as SimCategory[];
const BLANK: SimInput = { name: "", category: "strength", minutes: 30, impact: "low", xp: 40, moves: [{ name: "" }] };

export function SimDeck({ initial, xp: initialXp }: { initial: Data; xp: number }) {
  const [sims, setSims] = useState(initial.sims);
  const [plan, setPlan] = useState(initial.plan);
  const [logs, setLogs] = useState(initial.logs);
  const [xp, setXp] = useState(initialXp);
  const [today, setToday] = useState<Ymd | null>(null);
  const [weekStart, setWeekStart] = useState<Ymd | null>(null);
  const [planning, setPlanning] = useState<Ymd | null>(null);
  const [running, setRunning] = useState<{ sim: Sim; checked: number[] } | null>(null);
  const [editing, setEditing] = useState<{ id?: string; input: SimInput } | null>(null);
  const [status, setStatus] = useState<string | null>(initial.ok ? null : "Couldn't load everything. Showing what arrived.");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = todayYmd();
    setToday(t);
    setWeekStart(startOfWeek(t));
  }, []);

  const byId = useMemo(() => new Map(sims.map((s) => [s.id, s])), [sims]);
  const planOn = (d: Ymd) => plan.find((p) => p.date === d);
  const logsOn = (d: Ymd) => logs.filter((l) => l.on_date === d);
  const doneSim = (d: Ymd, simId: string | null) => logs.some((l) => l.on_date === d && l.sim_id === simId);
  const { level, into } = levelOf(xp);
  const runStreak = today ? streak(logs, plan, today) : 0;

  async function setDay(date: Ymd, next: { simId: string } | { rest: true } | null) {
    const before = plan;
    setPlan((cur) => [
      ...cur.filter((p) => p.date !== date),
      ...(next ? [{ date, sim_id: "simId" in next ? next.simId : null, is_rest: "rest" in next }] : []),
    ]);
    setPlanning(null);
    const r = await planDay(date, next);
    if (!r.ok) {
      setPlan(before);
      setStatus("Couldn't save the plan. Try again.");
    }
  }

  async function finish(sim: Sim) {
    if (!today || busy) return;
    setBusy(true);
    const r = await completeSim(sim.id, today);
    setBusy(false);
    if (!r.ok) {
      setStatus("Couldn't log that sim. Check your connection and try again.");
      return;
    }
    setRunning(null);
    if (!doneSim(today, sim.id)) {
      setLogs((cur) => [...cur, { sim_id: sim.id, on_date: today, xp_awarded: r.xp }]);
      setXp((x) => x + r.xp);
    }
    setStatus(`${cheerFor(sim.id + today)}${r.xp ? ` +${r.xp} XP.` : ""}`);
  }

  async function undo(log: SimLog) {
    if (!log.sim_id) return;
    const r = await undoSim(log.sim_id, log.on_date);
    if (!r.ok) return setStatus("Couldn't undo that. Try again.");
    setLogs((cur) => cur.filter((l) => !(l.sim_id === log.sim_id && l.on_date === log.on_date)));
    setXp((x) => Math.max(0, x - log.xp_awarded));
    setStatus(null);
  }

  async function loadStarters() {
    setBusy(true);
    const r = await addStarterSims();
    setBusy(false);
    if (r.ok) setSims((cur) => [...cur, ...r.sims]);
    else setStatus("Couldn't add the starter sims. Try again.");
  }

  async function remove(sim: Sim) {
    if (!confirm(`Delete "${sim.name}" from the sim bank? Past logs stay.`)) return;
    const r = await deleteSim(sim.id);
    if (r.ok) {
      setSims((cur) => cur.filter((s) => s.id !== sim.id));
      setPlan((cur) => cur.map((p) => (p.sim_id === sim.id ? { ...p, sim_id: null } : p)));
    } else setStatus("Couldn't delete that sim.");
  }

  // The most recent planned sim this past week that didn't happen.
  const missed = useMemo(() => {
    if (!today) return null;
    for (let i = 1; i <= 6; i++) {
      const d = addDays(today, -i);
      const p = plan.find((x) => x.date === d);
      if (p?.sim_id && !p.is_rest && !logs.some((l) => l.on_date === d && l.sim_id === p.sim_id) && byId.has(p.sim_id))
        return { date: d, sim: byId.get(p.sim_id)! };
    }
    return null;
  }, [today, plan, logs, byId]);

  if (!today || !weekStart) return <div className={styles.wrap} aria-busy="true" />;

  const todayPlan = planOn(today);
  const todayLogs = logsOn(today);
  const plannedSim = todayPlan?.sim_id ? byId.get(todayPlan.sim_id) : undefined;
  const canMove = missed && !plannedSim && !todayLogs.length;

  // ——— Today ———
  function todayCard() {
    if (running) {
      const { sim, checked } = running;
      return (
        <div className={styles.run}>
          <div className={styles.cardHead}>
            <div>
              <p className="t-label">In the sim · {sim.minutes} min</p>
              <h3 className="t-heading">{sim.name}</h3>
            </div>
            <button type="button" className={styles.iconBtn} onClick={() => setRunning(null)} aria-label="Stop without logging">
              <X size={20} aria-hidden />
            </button>
          </div>
          {sim.moves.length ? (
            <ul className={styles.moves}>
              {sim.moves.map((m, i) => {
                const on = checked.includes(i);
                return (
                  <li key={i}>
                    <button
                      type="button"
                      className={styles.moveBtn}
                      aria-pressed={on}
                      onClick={() => setRunning({ sim, checked: on ? checked.filter((x) => x !== i) : [...checked, i] })}
                    >
                      <span className={styles.box} aria-hidden>
                        {on && <Check size={16} />}
                      </span>
                      <span className={styles.moveText}>
                        <span>{moveLine(m)}</span>
                        {m.notes && <span className={styles.sub}>{m.notes}</span>}
                      </span>
                    </button>
                    {m.video && (
                      <a className={styles.iconBtn} href={m.video} target="_blank" rel="noreferrer" aria-label={`Video for ${m.name}`}>
                        <ExternalLink size={18} aria-hidden />
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className={styles.sub}>No moves listed. Do it your way.</p>
          )}
          <p className={styles.sub}>
            {checked.length} of {sim.moves.length} moves
          </p>
          <button type="button" className="btn btn-primary" onClick={() => finish(sim)} disabled={busy}>
            Finish sim{sim.xp ? ` · +${sim.xp} XP` : ""}
          </button>
        </div>
      );
    }
    if (todayLogs.length) {
      return (
        <div className={styles.cardBody}>
          {todayLogs.map((l) => (
            <div key={l.sim_id} className={styles.doneRow}>
              <span className={styles.doneMark} aria-hidden>
                <Check size={18} />
              </span>
              <span className="t-heading">{(l.sim_id && byId.get(l.sim_id)?.name) || "Sim"} complete</span>
              <button type="button" className="btn btn-ghost" onClick={() => undo(l)}>
                Undo
              </button>
            </div>
          ))}
          <p className={styles.sub}>Logged for today. Want more? Pick any sim below.</p>
        </div>
      );
    }
    if (plannedSim) {
      return (
        <div className={styles.cardBody}>
          <h3 className="t-heading">{plannedSim.name}</h3>
          <p className={styles.sub}>
            {CATEGORY_LABEL[plannedSim.category]} · {plannedSim.minutes} min · {IMPACT_LABEL[plannedSim.impact]} · {plannedSim.xp} XP
          </p>
          <div className={styles.actions}>
            <button type="button" className="btn btn-primary" onClick={() => setRunning({ sim: plannedSim, checked: [] })}>
              <Play size={18} aria-hidden /> Start
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setPlanning(today)}>
              Change
            </button>
          </div>
        </div>
      );
    }
    if (todayPlan?.is_rest) {
      return (
        <div className={styles.cardBody}>
          <h3 className="t-heading">Rest day</h3>
          <p className={styles.sub}>Recovery is part of the training. Your streak holds.</p>
          <button type="button" className="btn btn-ghost" onClick={() => setPlanning(today)}>
            Change
          </button>
        </div>
      );
    }
    return (
      <div className={styles.cardBody}>
        <p className={styles.sub}>Nothing planned today.</p>
        {sims.length > 0 && (
          <button type="button" className="btn" onClick={() => setPlanning(today)}>
            Plan today
          </button>
        )}
      </div>
    );
  }

  // ——— Planner for one day ———
  function planner(date: Ymd) {
    const p = planOn(date);
    return (
      <div className={styles.planner} role="group" aria-label={`Plan ${dayLabel(date, today!)}`}>
        <div className={styles.cardHead}>
          <h3 className="t-heading">{dayLabel(date, today!)}</h3>
          <button type="button" className={styles.iconBtn} onClick={() => setPlanning(null)} aria-label="Close">
            <X size={20} aria-hidden />
          </button>
        </div>
        <div className={styles.options}>
          {sims.map((s) => (
            <button
              key={s.id}
              type="button"
              className={styles.option}
              aria-pressed={p?.sim_id === s.id}
              onClick={() => setDay(date, { simId: s.id })}
            >
              <span>{s.name}</span>
              <span className={styles.sub}>
                {CATEGORY_LABEL[s.category]} · {s.minutes} min
              </span>
            </button>
          ))}
          <button type="button" className={styles.option} aria-pressed={Boolean(p?.is_rest)} onClick={() => setDay(date, { rest: true })}>
            <span>Rest day</span>
            <span className={styles.sub}>Pauses the streak, never breaks it</span>
          </button>
        </div>
        {p && (
          <button type="button" className="btn btn-ghost" onClick={() => setDay(date, null)}>
            Clear this day
          </button>
        )}
      </div>
    );
  }

  // ——— Week ———
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  function dayCell(d: Ymd) {
    const p = planOn(d);
    const done = logsOn(d);
    const sim = p?.sim_id ? byId.get(p.sim_id) : undefined;
    const state = done.length ? "done" : p?.is_rest ? "rest" : sim ? (d < today! ? "missed" : "planned") : "open";
    const label = done.length
      ? ((done[0].sim_id && byId.get(done[0].sim_id)?.name) ?? "Done")
      : p?.is_rest
        ? "Rest"
        : (sim?.name ?? (d < today! ? "" : "Plan"));
    return (
      <button
        key={d}
        type="button"
        className={styles.day}
        data-state={state}
        data-today={d === today || undefined}
        aria-pressed={planning === d}
        aria-label={`${dayLabel(d, today!)}: ${state === "open" ? "nothing planned" : `${label}${state === "done" ? ", done" : state === "missed" ? ", didn't happen" : ""}`}`}
        onClick={() => setPlanning(planning === d ? null : d)}
      >
        <span className="t-label">{weekdayShort(d)}</span>
        <span className={styles.dayNum}>{fromYmd(d).getDate()}</span>
        <span className={styles.dayState}>
          {state === "done" && <Check size={14} aria-hidden />}
          {state === "open" && d >= today! && <Plus size={14} aria-hidden />}
          <span className={styles.dayName}>{label}</span>
        </span>
      </button>
    );
  }

  // ——— Sim bank ———
  function simCard(s: Sim) {
    return (
      <li key={s.id}>
        <details className={styles.sim}>
          <summary>
            <span className={styles.simName}>{s.name}</span>
            <span className={styles.sub}>
              {s.minutes} min · {IMPACT_LABEL[s.impact]} · {s.xp} XP
            </span>
          </summary>
          {s.moves.length > 0 && (
            <ul className={styles.moveList}>
              {s.moves.map((m, i) => (
                <li key={i}>
                  {moveLine(m)}
                  {m.notes && <span className={styles.sub}> · {m.notes}</span>}
                  {m.video && (
                    <>
                      {" "}
                      <a href={m.video} target="_blank" rel="noreferrer">
                        Video
                      </a>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className={styles.actions}>
            <button type="button" className="btn" onClick={() => setRunning({ sim: s, checked: [] })}>
              <Play size={16} aria-hidden /> Start now
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setEditing({ id: s.id, input: { ...s, moves: s.moves.length ? s.moves : [{ name: "" }] } })}>
              <Pencil size={16} aria-hidden /> Edit
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => remove(s)}>
              <Trash2 size={16} aria-hidden /> Delete
            </button>
          </div>
        </details>
      </li>
    );
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.readouts}>
        <div className={styles.readout}>
          <span className="t-label">Level</span>
          <span className={styles.num}>{level}</span>
          <div className={styles.bar} role="progressbar" aria-valuenow={into} aria-valuemin={0} aria-valuemax={300} aria-label="XP to next level">
            <span style={{ width: `${(into / 300) * 100}%` }} />
          </div>
        </div>
        <div className={styles.readout}>
          <span className="t-label">XP</span>
          <span className={styles.num}>{xp}</span>
          <span className={styles.sub}>Sims and chores</span>
        </div>
        <div className={styles.readout}>
          <span className="t-label">Streak</span>
          <span className={styles.num}>{runStreak}</span>
          <span className={styles.sub}>{runStreak === 1 ? "day" : "days"} · rest days pause it</span>
        </div>
      </div>

      <p className={styles.status} role="status" aria-live="polite">
        {status ?? ""}
      </p>

      <section className={styles.card} aria-label="Today's sim">
        <p className="t-label">Today&apos;s sim</p>
        {todayCard()}
      </section>

      {canMove && missed && (
        <div className={styles.missed}>
          <p>
            {dayLabel(missed.date, today)}&apos;s {missed.sim.name} didn&apos;t happen. That&apos;s fine; the course is adjustable.
          </p>
          <button
            type="button"
            className="btn"
            onClick={async () => {
              await setDay(today, { simId: missed.sim.id });
              await setDay(missed.date, null);
            }}
          >
            Move to today
          </button>
        </div>
      )}

      <section className={styles.group} aria-label="This week">
        <div className={styles.groupHead}>
          <h2 className="t-label">This week</h2>
          <div className={styles.shift}>
            <button type="button" className={styles.iconBtn} onClick={() => setWeekStart(addDays(weekStart, -7))} aria-label="Previous week">
              ‹
            </button>
            <button type="button" className={styles.iconBtn} onClick={() => setWeekStart(addDays(weekStart, 7))} aria-label="Next week">
              ›
            </button>
          </div>
        </div>
        <div className={styles.week}>{week.map(dayCell)}</div>
        {planning && (sims.length ? planner(planning) : <p className={styles.sub}>Add a sim to the bank first.</p>)}
      </section>

      <section className={styles.group} aria-label="Sim bank">
        <div className={styles.groupHead}>
          <h2 className="t-label">Sim bank</h2>
          <button type="button" className="btn" onClick={() => setEditing({ input: { ...BLANK, moves: [{ name: "" }] } })}>
            <Plus size={18} aria-hidden /> New sim
          </button>
        </div>
        {editing && (
          <SimEditor
            key={editing.id ?? "new"}
            initial={editing.input}
            isNew={!editing.id}
            onCancel={() => setEditing(null)}
            onSave={async (input) => {
              const r = await saveSim(input, editing.id);
              if (!r.ok) return r.error;
              setSims((cur) => [...cur.filter((s) => s.id !== r.sim.id), r.sim].sort((a, b) => a.name.localeCompare(b.name)));
              setEditing(null);
              return null;
            }}
          />
        )}
        {sims.length === 0 ? (
          <div className={styles.empty}>
            <div className={`dot-grid ${styles.emptyDots}`} aria-hidden />
            <div className={styles.emptyInner}>
              <p className="t-heading">The sim bank is empty</p>
              <p className="t-small">
                Load a few general, low-impact routines to start, then edit them to fit. Go by whatever your doctor or trainer
                recommends.
              </p>
              <button type="button" className="btn btn-primary" onClick={loadStarters} disabled={busy}>
                Load starter sims
              </button>
            </div>
          </div>
        ) : (
          CATEGORIES.filter((c) => sims.some((s) => s.category === c)).map((c) => (
            <div key={c} className={styles.category}>
              <h3 className={styles.catHead}>{CATEGORY_LABEL[c]}</h3>
              <ul className={styles.simList}>{sims.filter((s) => s.category === c).map(simCard)}</ul>
            </div>
          ))
        )}
      </section>
    </div>
  );
}

function SimEditor({
  initial,
  isNew,
  onSave,
  onCancel,
}: {
  initial: SimInput;
  isNew: boolean;
  onSave: (input: SimInput) => Promise<string | null>;
  onCancel: () => void;
}) {
  const [f, setF] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const setMove = (i: number, patch: Partial<Move>) => setF({ ...f, moves: f.moves.map((m, j) => (j === i ? { ...m, ...patch } : m)) });

  return (
    <form
      className={styles.editor}
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        setError(await onSave(f));
        setSaving(false);
      }}
    >
      <div className={styles.cardHead}>
        <h3 className="t-heading">{isNew ? "New sim" : "Edit sim"}</h3>
        <button type="button" className={styles.iconBtn} onClick={onCancel} aria-label="Cancel">
          <X size={20} aria-hidden />
        </button>
      </div>
      <label className={styles.field}>
        <span className="t-label">Name</span>
        <input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={80} required />
      </label>
      <div className={styles.fieldRow}>
        <label className={styles.field}>
          <span className="t-label">Category</span>
          <select className="input" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as SimCategory })}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABEL[c]}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span className="t-label">Impact</span>
          <select className="input" value={f.impact} onChange={(e) => setF({ ...f, impact: e.target.value as SimInput["impact"] })}>
            {(Object.keys(IMPACT_LABEL) as SimInput["impact"][]).map((k) => (
              <option key={k} value={k}>
                {IMPACT_LABEL[k]}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span className="t-label">Minutes</span>
          <input className="input" type="number" inputMode="numeric" min={1} max={240} value={f.minutes} onChange={(e) => setF({ ...f, minutes: Number(e.target.value) })} />
        </label>
        <label className={styles.field}>
          <span className="t-label">XP</span>
          <input className="input" type="number" inputMode="numeric" min={0} max={200} value={f.xp} onChange={(e) => setF({ ...f, xp: Number(e.target.value) })} />
        </label>
      </div>

      <fieldset className={styles.moveEditor}>
        <legend className="t-label">Moves</legend>
        {f.moves.map((m, i) => (
          <div key={i} className={styles.moveRow}>
            <input className="input" aria-label={`Move ${i + 1} name`} placeholder="Move" value={m.name} onChange={(e) => setMove(i, { name: e.target.value })} />
            <input
              className="input"
              aria-label={`Move ${i + 1} sets`}
              placeholder="Sets"
              inputMode="numeric"
              value={m.sets ?? ""}
              onChange={(e) => setMove(i, { sets: e.target.value ? Number(e.target.value.replace(/\D/g, "")) || undefined : undefined })}
            />
            <input className="input" aria-label={`Move ${i + 1} reps or time`} placeholder="Reps or time" value={m.amount ?? ""} onChange={(e) => setMove(i, { amount: e.target.value })} />
            <input className="input" aria-label={`Move ${i + 1} notes`} placeholder="Notes" value={m.notes ?? ""} onChange={(e) => setMove(i, { notes: e.target.value })} />
            <input className="input" aria-label={`Move ${i + 1} video link`} placeholder="Video link (optional)" type="url" value={m.video ?? ""} onChange={(e) => setMove(i, { video: e.target.value })} />
            <button type="button" className={styles.iconBtn} aria-label={`Remove move ${i + 1}`} onClick={() => setF({ ...f, moves: f.moves.filter((_, j) => j !== i) })}>
              <Trash2 size={18} aria-hidden />
            </button>
          </div>
        ))}
        <button type="button" className="btn btn-ghost" onClick={() => setF({ ...f, moves: [...f.moves, { name: "" }] })}>
          <Plus size={16} aria-hidden /> Add a move
        </button>
      </fieldset>

      <div className={styles.formFoot}>
        {error ? <p className={styles.error}>{error}</p> : <span />}
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? "Saving…" : "Save sim"}
        </button>
      </div>
    </form>
  );
}
