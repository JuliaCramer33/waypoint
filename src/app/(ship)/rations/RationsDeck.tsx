"use client";

import { useEffect, useMemo, useState } from "react";
import { BellRing, Check, Droplet, Minus, Pencil, Plus, ShoppingCart, Star, Trash2, X } from "lucide-react";
import {
  addStarterFoods,
  deleteFood,
  logEntry,
  removeEntry,
  saveFood,
  saveGoals,
  setEaten,
  setFavorite,
  type FoodInput,
  type LogInput,
  type RationsData,
} from "@/app/actions/rations";
import { addIngredients } from "@/app/actions/galley";
import { addAlert } from "@/app/actions/alerts";
import { addDays, fromYmd, todayYmd, weekdayShort, type Ymd } from "@/lib/dates";
import {
  BENTO_LABEL,
  BENTO_SLOTS,
  DAY_SLOTS,
  grams,
  KIND_LABEL,
  suggestions,
  totals,
  type BentoSlot,
  type Entry,
  type Food,
  type FoodKind,
  type Goals,
  type Slot,
} from "@/lib/rations";
import styles from "./rations.module.css";

const KINDS = Object.keys(KIND_LABEL) as FoodKind[];
const BLANK: FoodInput = { name: "", kind: "snack", bento: "protein", protein: 0, fiber: 0, serving: "" };

/** Which part of the day it is, for one-tap logs that don't say. */
function slotNow(): Slot {
  const h = new Date().getHours() + new Date().getMinutes() / 60;
  if (h < 10.5) return "breakfast";
  if (h < 11.75) return "morning";
  if (h < 13.5) return "lunch";
  if (h < 17) return "afternoon";
  return "dinner";
}

const pg = (f: { protein: number; fiber: number }) => `${grams(f.protein)} protein · ${grams(f.fiber)} fiber`;

export function RationsDeck({ initial }: { initial: RationsData }) {
  const [foods, setFoods] = useState(initial.foods);
  const [entries, setEntries] = useState(initial.entries);
  const [goals, setGoals] = useState(initial.goals);
  const [today, setToday] = useState<Ymd | null>(null);
  const [picking, setPicking] = useState<{ slot: Slot; bento?: BentoSlot } | null>(null);
  const [bentoDay, setBentoDay] = useState<Ymd | null>(null);
  const [editing, setEditing] = useState<{ id?: string; input: FoodInput } | null>(null);
  const [status, setStatus] = useState<string | null>(initial.ok ? null : "Couldn't load everything. Showing what arrived.");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = todayYmd();
    setToday(t);
    setBentoDay(t);
  }, []);

  const todays = useMemo(() => entries.filter((e) => e.date === today), [entries, today]);
  const sum = totals(todays);
  const next = today ? suggestions(foods, todays, goals) : [];
  const drinks = foods.filter((f) => f.kind === "drink");
  const bentoMode = goals.bento_days || todays.some((e) => e.slot === "bento");

  function flash(msg: string) {
    setStatus(msg);
    setTimeout(() => setStatus((s) => (s === msg ? null : s)), 4000);
  }

  async function log(input: LogInput, label?: string) {
    setPicking(null);
    const r = await logEntry(input);
    if (!r.ok) return setStatus(r.error);
    setEntries((cur) => [...cur, r.entry]);
    if (label) flash(label);
  }

  async function remove(e: Entry) {
    setEntries((cur) => cur.filter((x) => x.id !== e.id));
    const r = await removeEntry(e.id);
    if (!r.ok) {
      setEntries((cur) => [...cur, e]);
      setStatus("Couldn't remove that. Try again.");
    }
  }

  async function toggleEaten(e: Entry) {
    const eaten = !e.logged;
    const patch = (on: boolean) =>
      setEntries((cur) => cur.map((x) => (x.id === e.id ? { ...x, logged: on, logged_at: on ? new Date().toISOString() : null } : x)));
    patch(eaten);
    const r = await setEaten(e.id, eaten);
    if (!r.ok) {
      patch(!eaten);
      setStatus("Couldn't save that. Try again.");
    }
  }

  async function lastWater() {
    const w = [...todays].reverse().find((e) => e.slot === "water");
    if (w) await remove(w);
  }

  async function starters() {
    setBusy(true);
    const r = await addStarterFoods();
    setBusy(false);
    if (!r.ok) return setStatus("Couldn't add the starter foods. Try again.");
    setFoods(r.foods);
    flash("Starter foods added. Edit any of them to match your labels.");
  }

  async function star(f: Food) {
    setFoods((cur) => cur.map((x) => (x.id === f.id ? { ...x, favorite: !f.favorite } : x)));
    const r = await setFavorite(f.id, !f.favorite);
    if (!r.ok) setFoods((cur) => cur.map((x) => (x.id === f.id ? { ...x, favorite: f.favorite } : x)));
  }

  async function bentoToSupply() {
    if (!bentoDay) return;
    const names = [...new Set(entries.filter((e) => e.date === bentoDay && e.slot === "bento").map((e) => e.name))];
    if (!names.length) return flash("Pick some bento items first.");
    setBusy(true);
    const r = await addIngredients(names.map((name) => ({ name, note: "Bento" })));
    setBusy(false);
    flash(r.ok ? (r.added ? `Added ${r.added} to the Supply Run.` : "Already on the Supply Run.") : "Couldn't reach the Supply Run. Try again.");
  }

  async function oatsReminder() {
    const d = new Date();
    d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7));
    d.setHours(16, 0, 0, 0);
    setBusy(true);
    const r = await addAlert({
      title: "Batch-cook steel-cut oats for the week",
      dueAt: d.toISOString(),
      forHousehold: false,
      repeat: "weekly",
      push: true,
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
    setBusy(false);
    flash(r.ok ? "Set: a reminder every Sunday at 4pm to batch your oats." : r.error);
  }

  async function updateGoals(next: Goals) {
    const before = goals;
    setGoals(next);
    const r = await saveGoals(next);
    if (!r.ok) {
      setGoals(before);
      setStatus(r.error);
    } else setGoals(r.goals);
  }

  if (!today || !bentoDay) return <div className={styles.wrap} aria-busy />;

  if (!foods.length)
    return (
      <div className={styles.wrap}>
        <div className={styles.card}>
          <h2 className="t-heading">Set up your food list</h2>
          <p className={styles.sub}>
            Start with about 50 grab-and-go foods: hot oatmeal breakfasts, easy lunches, and snacks sorted for a bento box. No
            mushrooms, no cottage cheese, no shakes. Protein and fiber are typical label numbers; edit anything.
          </p>
          <div className={styles.actions}>
            <button className="btn btn-primary" onClick={starters} disabled={busy}>
              Add the starter foods
            </button>
            <button className="btn" onClick={() => setEditing({ input: { ...BLANK } })}>
              Start from scratch
            </button>
          </div>
        </div>
        {editing && <FoodEditor {...{ editing, setEditing, setFoods, setStatus }} />}
        <p className={styles.status} role="status">{status}</p>
      </div>
    );

  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const bentoItems = entries.filter((e) => e.date === bentoDay && e.slot === "bento");

  return (
    <div className={styles.wrap}>
      <p className={styles.status} role="status" aria-live="polite">
        {status}
      </p>

      <div className={styles.readouts}>
        <Readout label="Protein" value={sum.protein} goal={goals.protein_goal} unit="g" />
        <Readout label="Fiber" value={sum.fiber} goal={goals.fiber_goal} unit="g" />
        <div className={styles.readout}>
          <span className="t-label">Water</span>
          <span className={styles.num}>
            {sum.water}
            <small>/{goals.water_goal}</small>
          </span>
          <div className={styles.waterRow}>
            <button className={styles.iconBtn} aria-label="Remove a cup of water" onClick={lastWater} disabled={!sum.water}>
              <Minus size={20} />
            </button>
            <button className={`btn btn-primary ${styles.cupBtn}`} aria-label="Add a cup of water" onClick={() => log({ date: today, slot: "water" })}>
              <Droplet size={18} /> <span className={styles.cupLabel}>Cup</span>
            </button>
          </div>
        </div>
      </div>

      {next.length > 0 && (
        <section className={styles.card} aria-labelledby="next-h">
          <h2 id="next-h" className="t-label">
            {sum.protein < goals.protein_goal
              ? `${grams(Math.round(goals.protein_goal - sum.protein))} protein to go · good next picks`
              : `Protein's covered · ${grams(Math.round(goals.fiber_goal - sum.fiber))} fiber to go`}
          </h2>
          <div className={styles.chips}>
            {next.map((f) => (
              <button key={f.id} className={styles.chip} onClick={() => log({ date: today, slot: slotNow(), foodId: f.id }, `Logged ${f.name}.`)}>
                <Plus size={16} /> {f.name}
                <span>{pg(f)}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {drinks.length > 0 && (
        <section className={styles.group} aria-labelledby="drinks-h">
          <h2 id="drinks-h" className="t-label">
            Drinks count too
          </h2>
          <div className={styles.chips}>
            {drinks.map((f) => {
              const n = todays.filter((e) => e.food_id === f.id).length;
              return (
                <button key={f.id} className={styles.chip} onClick={() => log({ date: today, slot: "drink", foodId: f.id }, `Logged ${f.name}.`)}>
                  <Plus size={16} /> {f.name}
                  <span>
                    {grams(f.protein)} protein{n ? ` · ×${n} today` : ""}
                  </span>
                </button>
              );
            })}
          </div>
          <EntryList entries={todays.filter((e) => e.slot === "drink")} onRemove={remove} />
        </section>
      )}

      <section className={styles.group} aria-labelledby="day-h">
        <div className={styles.groupHead}>
          <h2 id="day-h" className="t-label">
            Today
          </h2>
          <label className={styles.toggle}>
            <input type="checkbox" checked={goals.bento_days} onChange={(e) => updateGoals({ ...goals, bento_days: e.target.checked })} />
            Bento instead of lunch
          </label>
        </div>
        {DAY_SLOTS.filter((d) => !(bentoMode && d.slot === "lunch")).map((d) => {
          const here = todays.filter((e) => e.slot === d.slot);
          return (
            <div key={d.slot} className={styles.slot}>
              <div className={styles.slotHead}>
                <div>
                  <h3 className={styles.slotName}>{d.label}</h3>
                  <span className={styles.sub}>{d.when}</span>
                </div>
                <button className="btn" onClick={() => setPicking(picking?.slot === d.slot ? null : { slot: d.slot })} aria-expanded={picking?.slot === d.slot}>
                  <Plus size={18} /> Add
                </button>
              </div>
              <EntryList entries={here} onRemove={remove} />
              {picking?.slot === d.slot && (
                <Picker
                  foods={foods}
                  kinds={d.kinds}
                  onPick={(f) => log({ date: today, slot: d.slot, foodId: f.id })}
                  onCustom={(c, save) => customLog(d.slot, c, save)}
                  onClose={() => setPicking(null)}
                />
              )}
            </div>
          );
        })}
      </section>

      {bentoMode && (
        <section className={styles.card} aria-labelledby="bento-h">
          <div className={styles.groupHead}>
            <h2 id="bento-h" className="t-heading">
              Bento box
            </h2>
            <div className={styles.seg} role="group" aria-label="Which day">
              {[today, addDays(today, 1)].map((d) => (
                <button key={d} aria-pressed={bentoDay === d} onClick={() => setBentoDay(d)}>
                  {d === today ? "Today" : "Tomorrow"}
                </button>
              ))}
            </div>
          </div>
          <p className={styles.sub}>
            {bentoDay === today ? "Tap things as you eat them; they count when they're ticked." : "Pack it tonight: pick one or two from each slot."}
          </p>
          <div className={styles.bento}>
            {BENTO_SLOTS.map((b) => {
              const inSlot = bentoItems.filter((e) => foods.find((f) => f.id === e.food_id)?.bento === b || (!e.food_id && b === "treat"));
              return (
                <div key={b} className={styles.compartment}>
                  <span className="t-label">{BENTO_LABEL[b]}</span>
                  {inSlot.map((e) => (
                    <div key={e.id} className={styles.bentoItem}>
                      <button
                        className={styles.eat}
                        aria-pressed={e.logged}
                        disabled={bentoDay !== today}
                        onClick={() => toggleEaten(e)}
                        aria-label={`${e.name}${e.logged ? ", eaten" : ""}`}
                      >
                        <span className={styles.box}>{e.logged && <Check size={16} />}</span>
                        <span className={styles.eatText}>
                          {e.name}
                          <small>{pg(e)}</small>
                        </span>
                      </button>
                      <button className={styles.iconBtn} aria-label={`Take ${e.name} out`} onClick={() => remove(e)}>
                        <X size={18} />
                      </button>
                    </div>
                  ))}
                  <button
                    className={`btn btn-ghost ${styles.slotAdd}`}
                    onClick={() => setPicking(picking?.bento === b ? null : { slot: "bento", bento: b })}
                    aria-expanded={picking?.bento === b}
                  >
                    <Plus size={16} /> Pick
                  </button>
                  {picking?.bento === b && (
                    <Picker
                      foods={foods.filter((f) => f.bento === b)}
                      kinds={["snack"]}
                      onPick={(f) => log({ date: bentoDay, slot: "bento", foodId: f.id })}
                      onClose={() => setPicking(null)}
                    />
                  )}
                </div>
              );
            })}
          </div>
          <div className={styles.actions}>
            <span className={styles.sub}>
              Box total: {pg(totalsOf(bentoItems))}
            </span>
            <button className="btn" onClick={bentoToSupply} disabled={busy}>
              <ShoppingCart size={18} /> Add to Supply Run
            </button>
          </div>
        </section>
      )}

      <section className={styles.group} aria-labelledby="week-h">
        <h2 id="week-h" className="t-label">
          Last 7 days
        </h2>
        <div className={styles.week}>
          {week.map((d) => {
            const t = totals(entries.filter((e) => e.date === d));
            const pct = Math.min(100, (t.protein / goals.protein_goal) * 100);
            return (
              <div key={d} className={styles.dayCol} data-today={d === today || undefined} title={`${t.protein}g protein, ${t.fiber}g fiber`}>
                <div className={styles.barTrack} aria-hidden>
                  <span style={{ height: `${pct}%` }} data-met={pct >= 100 || undefined} />
                </div>
                <span className={styles.dayNum}>{Math.round(t.protein)}</span>
                <span className="t-label">{weekdayShort(d)}</span>
                <span className="visually-hidden">
                  {fromYmd(d).toDateString()}: {t.protein} grams protein, {t.fiber} grams fiber
                </span>
              </div>
            );
          })}
        </div>
        <p className={styles.sub}>Grams of protein a day; a full bar means you hit {goals.protein_goal}g.</p>
      </section>

      <details className={styles.drawer}>
        <summary className="t-heading">My foods ({foods.length})</summary>
        <div className={styles.drawerBody}>
          <button className="btn" onClick={() => setEditing({ input: { ...BLANK } })}>
            <Plus size={18} /> New food
          </button>
          {editing && <FoodEditor {...{ editing, setEditing, setFoods, setStatus }} />}
          {KINDS.map((k) => {
            const list = foods.filter((f) => f.kind === k).sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.name.localeCompare(b.name));
            if (!list.length) return null;
            return (
              <div key={k} className={styles.group}>
                <h3 className={styles.catHead}>{KIND_LABEL[k]}</h3>
                <ul className={styles.foodList}>
                  {list.map((f) => (
                    <li key={f.id} className={styles.food}>
                      <button className={styles.iconBtn} aria-pressed={f.favorite} aria-label={`Favorite ${f.name}`} onClick={() => star(f)}>
                        <Star size={20} fill={f.favorite ? "currentColor" : "none"} />
                      </button>
                      <div className={styles.foodText}>
                        <span>{f.name}</span>
                        <span className={styles.sub}>
                          {pg(f)}
                          {f.serving ? ` · ${f.serving}` : ""}
                          {f.bento ? ` · ${BENTO_LABEL[f.bento]}` : ""}
                        </span>
                      </div>
                      <button
                        className={styles.iconBtn}
                        aria-label={`Edit ${f.name}`}
                        onClick={() =>
                          setEditing({
                            id: f.id,
                            input: { name: f.name, kind: f.kind, bento: f.bento, protein: f.protein, fiber: f.fiber, serving: f.serving ?? "" },
                          })
                        }
                      >
                        <Pencil size={18} />
                      </button>
                      <button
                        className={styles.iconBtn}
                        aria-label={`Delete ${f.name}`}
                        onClick={async () => {
                          if (!confirm(`Delete ${f.name}? Past logs keep their numbers.`)) return;
                          const r = await deleteFood(f.id);
                          if (r.ok) setFoods((cur) => cur.filter((x) => x.id !== f.id));
                          else setStatus("Couldn't delete that. Try again.");
                        }}
                      >
                        <Trash2 size={18} />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          <button className="btn btn-ghost" onClick={starters} disabled={busy}>
            Add any missing starter foods
          </button>
        </div>
      </details>

      <details className={styles.drawer}>
        <summary className="t-heading">Goals & reminders</summary>
        <div className={styles.drawerBody}>
          <GoalsForm goals={goals} onSave={updateGoals} />
          <p className={styles.sub}>Your log is private: nobody else in the house can see it.</p>
          <button className="btn" onClick={oatsReminder} disabled={busy}>
            <BellRing size={18} /> Sunday reminder to batch-cook oats
          </button>
        </div>
      </details>
    </div>
  );

  async function customLog(slot: Slot, c: { name: string; protein: number; fiber: number; kind: FoodKind }, save: boolean) {
    if (save) {
      const r = await saveFood({ name: c.name, kind: c.kind, bento: null, protein: c.protein, fiber: c.fiber, serving: "" });
      if (r.ok) {
        setFoods((cur) => [...cur, r.food]);
        return log({ date: today!, slot, foodId: r.food.id });
      }
    }
    return log({ date: today!, slot, name: c.name, protein: c.protein, fiber: c.fiber });
  }
}

function totalsOf(list: Entry[]) {
  return list.reduce((a, e) => ({ protein: a.protein + e.protein, fiber: a.fiber + e.fiber }), { protein: 0, fiber: 0 });
}

function Readout({ label, value, goal, unit }: { label: string; value: number; goal: number; unit: string }) {
  const pct = Math.min(100, (value / goal) * 100);
  return (
    <div className={styles.readout}>
      <span className="t-label">{label}</span>
      <span className={styles.num}>
        {Math.round(value)}
        <small>
          /{goal}
          {unit}
        </small>
      </span>
      <div className={styles.bar} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.round(value)}>
        <span style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function EntryList({ entries, onRemove }: { entries: Entry[]; onRemove: (e: Entry) => void }) {
  if (!entries.length) return null;
  return (
    <ul className={styles.entries}>
      {entries.map((e) => (
        <li key={e.id}>
          <span className={styles.entryName}>{e.name}</span>
          <span className={styles.sub}>{pg(e)}</span>
          <button className={styles.iconBtn} aria-label={`Remove ${e.name}`} onClick={() => onRemove(e)}>
            <X size={18} />
          </button>
        </li>
      ))}
    </ul>
  );
}

function Picker({
  foods,
  kinds,
  onPick,
  onCustom,
  onClose,
}: {
  foods: Food[];
  kinds: FoodKind[];
  onPick: (f: Food) => void;
  onCustom?: (c: { name: string; protein: number; fiber: number; kind: FoodKind }, save: boolean) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [custom, setCustom] = useState({ name: "", protein: "", fiber: "", save: true });
  const list = foods
    .filter((f) => kinds.includes(f.kind) && f.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => Number(b.favorite) - Number(a.favorite) || kinds.indexOf(a.kind) - kinds.indexOf(b.kind) || a.name.localeCompare(b.name));
  return (
    <div className={styles.picker}>
      <div className={styles.pickerHead}>
        <input className="input" placeholder="Search your foods" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search your foods" />
        <button className={styles.iconBtn} aria-label="Close" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      <div className={styles.options}>
        {list.map((f) => (
          <button key={f.id} className={styles.option} onClick={() => onPick(f)}>
            <span className={styles.optName}>
              {f.favorite && <Star size={14} fill="currentColor" aria-label="Favorite" />} {f.name}
            </span>
            <span className={styles.sub}>
              {pg(f)}
              {f.serving ? ` · ${f.serving}` : ""}
            </span>
          </button>
        ))}
        {!list.length && <p className={styles.sub}>Nothing matches.</p>}
      </div>
      {onCustom && (
        <form
          className={styles.custom}
          onSubmit={(e) => {
            e.preventDefault();
            const name = (custom.name || q).trim();
            if (!name) return;
            onCustom({ name, protein: Number(custom.protein) || 0, fiber: Number(custom.fiber) || 0, kind: kinds[0] }, custom.save);
          }}
        >
          <span className="t-label">Something else</span>
          <div className={styles.customRow}>
            <input className="input" placeholder="What was it?" value={custom.name || q} onChange={(e) => setCustom({ ...custom, name: e.target.value })} aria-label="Food name" />
            <input className="input" inputMode="decimal" placeholder="Protein g" value={custom.protein} onChange={(e) => setCustom({ ...custom, protein: e.target.value })} aria-label="Protein grams" />
            <input className="input" inputMode="decimal" placeholder="Fiber g" value={custom.fiber} onChange={(e) => setCustom({ ...custom, fiber: e.target.value })} aria-label="Fiber grams" />
          </div>
          <div className={styles.actions}>
            <label className={styles.toggle}>
              <input type="checkbox" checked={custom.save} onChange={(e) => setCustom({ ...custom, save: e.target.checked })} />
              Save to my foods
            </label>
            <button className="btn btn-primary" type="submit">
              Log it
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function FoodEditor({
  editing,
  setEditing,
  setFoods,
  setStatus,
}: {
  editing: { id?: string; input: FoodInput };
  setEditing: (e: { id?: string; input: FoodInput } | null) => void;
  setFoods: React.Dispatch<React.SetStateAction<Food[]>>;
  setStatus: (s: string | null) => void;
}) {
  const [f, setF] = useState(editing.input);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className={styles.card}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const r = await saveFood(f, editing.id);
        setBusy(false);
        if (!r.ok) return setError(r.error);
        setFoods((cur) => (editing.id ? cur.map((x) => (x.id === editing.id ? r.food : x)) : [...cur, r.food]));
        setEditing(null);
        setStatus(`Saved ${r.food.name}.`);
      }}
    >
      <h3 className="t-heading">{editing.id ? "Edit food" : "New food"}</h3>
      <label className={styles.field}>
        <span className="t-label">Name</span>
        <input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required maxLength={80} />
      </label>
      <div className={styles.fieldRow}>
        <label className={styles.field}>
          <span className="t-label">Kind</span>
          <select className="input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as FoodKind })}>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </label>
        {f.kind === "snack" && (
          <label className={styles.field}>
            <span className="t-label">Bento slot</span>
            <select className="input" value={f.bento ?? ""} onChange={(e) => setF({ ...f, bento: (e.target.value || null) as BentoSlot | null })}>
              <option value="">None</option>
              {BENTO_SLOTS.map((b) => (
                <option key={b} value={b}>
                  {BENTO_LABEL[b]}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className={styles.field}>
          <span className="t-label">Protein (g)</span>
          <input className="input" inputMode="decimal" value={f.protein} onChange={(e) => setF({ ...f, protein: e.target.value as unknown as number })} />
        </label>
        <label className={styles.field}>
          <span className="t-label">Fiber (g)</span>
          <input className="input" inputMode="decimal" value={f.fiber} onChange={(e) => setF({ ...f, fiber: e.target.value as unknown as number })} />
        </label>
      </div>
      <label className={styles.field}>
        <span className="t-label">Serving</span>
        <input className="input" value={f.serving} onChange={(e) => setF({ ...f, serving: e.target.value })} maxLength={60} placeholder="e.g. 1 cup" />
      </label>
      {error && <p className={styles.error}>{error}</p>}
      <div className={styles.actions}>
        <button className="btn btn-primary" disabled={busy}>
          Save
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function GoalsForm({ goals, onSave }: { goals: Goals; onSave: (g: Goals) => void }) {
  const [g, setG] = useState({ p: String(goals.protein_goal), f: String(goals.fiber_goal), w: String(goals.water_goal) });
  return (
    <form
      className={styles.fieldRow}
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ ...goals, protein_goal: Number(g.p), fiber_goal: Number(g.f), water_goal: Number(g.w) });
      }}
    >
      <label className={styles.field}>
        <span className="t-label">Protein / day (g)</span>
        <input className="input" inputMode="numeric" value={g.p} onChange={(e) => setG({ ...g, p: e.target.value })} />
      </label>
      <label className={styles.field}>
        <span className="t-label">Fiber / day (g)</span>
        <input className="input" inputMode="numeric" value={g.f} onChange={(e) => setG({ ...g, f: e.target.value })} />
      </label>
      <label className={styles.field}>
        <span className="t-label">Water (cups)</span>
        <input className="input" inputMode="numeric" value={g.w} onChange={(e) => setG({ ...g, w: e.target.value })} />
      </label>
      <button className={`btn btn-primary ${styles.goalSave}`}>Save goals</button>
    </form>
  );
}
