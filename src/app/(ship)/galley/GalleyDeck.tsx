"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Pencil,
  Plus,
  Printer,
  Snowflake,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import {
  addIngredients,
  addStarterMeals,
  clearDinner,
  deleteMeal,
  loadGalley,
  saveMeal,
  setDinners,
  voteMeal,
  type DinnerInput,
  type GalleyData,
  type MealInput,
} from "@/app/actions/galley";
import {
  addDays,
  fromYmd,
  startOfWeek,
  todayYmd,
  weekdayShort,
  ymd,
  type Ymd,
} from "@/lib/dates";
import {
  EFFORT_HINT,
  EFFORT_LABEL,
  EFFORTS,
  effortsFor,
  planWeek,
  remindersFor,
  type Effort,
  type Meal,
  type Mood,
  type Vote,
} from "@/lib/galley";
import type { CrewMember } from "@/lib/crew";
import { useMember } from "@/components/shell/MemberContext";
import { useLiveTable } from "@/lib/useLiveTable";
import styles from "./galley.module.css";

const LIGHT_KEY = "wp_light_week";

export function GalleyDeck({
  initial,
  crew,
  live = true,
}: {
  initial: GalleyData;
  crew: CrewMember[];
  live?: boolean;
}) {
  const me = useMember();
  const adult = me.role === "adult";
  const kids = useMemo(() => crew.filter((c) => c.role === "kid"), [crew]);
  const adults = crew.filter((c) => c.role === "adult");
  // Julia plans, Mike cooks: the default cook is the first grown-up who isn't the captain.
  const defaultCook = (adults.find((c) => !c.is_captain) ?? adults[0] ?? me).id;

  const [meals, setMeals] = useState(initial.meals);
  const [dinners, setDinnerRows] = useState(initial.dinners);
  const [votes, setVotes] = useState(initial.votes);
  const [events, setEvents] = useState(initial.events);
  const [today, setToday] = useState<Ymd | null>(null);
  const [weekStart, setWeekStart] = useState<Ymd | null>(null);
  const [light, setLight] = useState(false);
  const [open, setOpen] = useState<Ymd | null>(null);
  const [shopping, setShopping] = useState(false);
  const [editing, setEditing] = useState<{
    id?: string;
    input: MealInput;
  } | null>(null);
  const [status, setStatus] = useState<string | null>(
    initial.ok ? null : "Couldn't load everything. Showing what arrived.",
  );
  const [busy, setBusy] = useState(false);
  const [picksFor, setPicksFor] = useState<string | null>(null);

  useEffect(() => {
    const t = todayYmd();
    setToday(t);
    setWeekStart(startOfWeek(t));
    try {
      setLight(localStorage.getItem(LIGHT_KEY) === "1");
    } catch {}
  }, []);

  const range = weekStart
    ? { from: addDays(weekStart, -7), to: addDays(weekStart, 13) }
    : null;
  async function refetch() {
    if (!range) return;
    const r = await loadGalley(range.from, range.to);
    if (!r.ok) return;
    setMeals(r.meals);
    setVotes(r.votes);
    setEvents(r.events);
    setDinnerRows((cur) => [
      ...cur.filter((d) => d.date < range.from || d.date > range.to),
      ...r.dinners,
    ]);
  }
  useLiveTable("dinner_plan", refetch, live);
  useLiveTable("recipes", refetch, live);
  // Moving to another week loads it.
  useEffect(() => {
    if (live && weekStart) refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekStart]);

  const byId = useMemo(() => new Map(meals.map((m) => [m.id, m])), [meals]);
  const crewName = (id: string | null) =>
    id ? (crew.find((c) => c.id === id)?.name ?? null) : null;

  // Activity nights: anything on the calendar from 3pm on.
  const busyDays = useMemo(() => {
    const out = new Set<Ymd>();
    for (const e of events) {
      if (e.all_day) continue;
      const d = new Date(e.starts_at);
      if (d.getHours() >= 15) out.add(ymd(d));
    }
    return out;
  }, [events]);

  if (!today || !weekStart)
    return <div className={styles.wrap} aria-busy="true" />;
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const dinnerOn = (d: Ymd) => dinners.find((x) => x.date === d);

  function entryFor(d: Ymd, patch: Partial<DinnerInput>): DinnerInput {
    const cur = dinnerOn(d);
    const e: DinnerInput = {
      date: d,
      recipeId: cur?.recipe_id ?? null,
      freeText: cur?.free_text ?? null,
      cookId: cur?.cook_id ?? defaultCook,
      mood: cur?.mood ?? null,
      ...patch,
    };
    const meal = e.recipeId ? byId.get(e.recipeId) : undefined;
    e.reminders = meal ? remindersFor(meal, d, crewName(e.cookId ?? null)) : [];
    return e;
  }

  async function save(entries: DinnerInput[], msg?: string) {
    const before = dinners;
    setDinnerRows((cur) => [
      ...cur.filter((x) => !entries.some((e) => e.date === x.date)),
      ...entries.map((e) => ({
        id: dinnerOn(e.date)?.id ?? `tmp-${e.date}`,
        date: e.date,
        recipe_id: e.recipeId ?? null,
        free_text: e.recipeId ? null : (e.freeText ?? null),
        cook_id: e.cookId ?? null,
        mood: e.mood ?? null,
      })),
    ]);
    const r = await setDinners(entries);
    if (!r.ok) {
      setDinnerRows(before);
      setStatus(r.error);
      return;
    }
    setDinnerRows((cur) => [
      ...cur.filter((x) => !r.dinners.some((d) => d.date === x.date)),
      ...r.dinners,
    ]);
    setStatus(msg ?? null);
  }

  async function clear(d: Ymd) {
    const before = dinners;
    setDinnerRows((cur) => cur.filter((x) => x.date !== d));
    setOpen(null);
    const r = await clearDinner(d);
    if (!r.ok) {
      setDinnerRows(before);
      setStatus("Couldn't clear that night.");
    }
  }

  async function autoPlan() {
    const openDays = week.filter((d) => d >= today!);
    const recent = dinners
      .filter(
        (d) =>
          d.date < weekStart! &&
          d.date >= addDays(weekStart!, -7) &&
          d.recipe_id,
      )
      .map((d) => d.recipe_id!);
    const picks = planWeek({
      days: openDays,
      dinners,
      meals,
      votes,
      kids: kids.map((k) => k.id),
      busyDays,
      light,
      recent,
    });
    if (!picks.length) {
      setStatus(
        meals.length
          ? "The rest of this week is planned. Use › to plan next week, or clear a night to re-plan it."
          : "Add some meals first.",
      );
      return;
    }
    setBusy(true);
    await save(
      picks.map((p) =>
        entryFor(p.date, { recipeId: p.recipeId, freeText: null }),
      ),
      `Planned ${picks.length} ${picks.length === 1 ? "night" : "nights"}. Tap any night to swap.`,
    );
    setBusy(false);
  }

  const pickOf = (mealId: string, memberId: string) =>
    votes.find((x) => x.recipe_id === mealId && x.member_id === memberId);

  async function setPick(meal: Meal, memberId: string, v: 1 | 0 | -1 | null, note?: string) {
    const before = votes;
    setVotes((cur) => [
      ...cur.filter((x) => !(x.recipe_id === meal.id && x.member_id === memberId)),
      ...(v === null ? [] : [{ recipe_id: meal.id, member_id: memberId, vote: v, note: v === 0 ? (note ?? null) : null } as Vote]),
    ]);
    const r = await voteMeal(meal.id, v, memberId, note);
    if (!r.ok) {
      setVotes(before);
      setStatus("Couldn't save that pick.");
    }
  }

  async function vote(meal: Meal, v: 1 | -1) {
    const mine = pickOf(meal.id, me.id)?.vote;
    setPick(meal, me.id, mine === v ? null : v);
  }

  // ——— Pieces ———

  function voteButtons(meal: Meal) {
    const mine = votes.find(
      (x) => x.recipe_id === meal.id && x.member_id === me.id,
    )?.vote;
    return (
      <span className={styles.votes}>
        <button
          type="button"
          className={styles.voteBtn}
          aria-pressed={mine === 1}
          aria-label={`I'd eat ${meal.name}`}
          onClick={() => vote(meal, 1)}
        >
          <ThumbsUp size={18} aria-hidden />
        </button>
        <button
          type="button"
          className={styles.voteBtn}
          aria-pressed={mine === -1}
          aria-label={`Not ${meal.name}`}
          onClick={() => vote(meal, -1)}
        >
          <ThumbsDown size={18} aria-hidden />
        </button>
      </span>
    );
  }

  function kidTags(meal: Meal) {
    return kids.map((k) => {
      const p = pickOf(meal.id, k.id);
      if (!p) return null;
      return (
        <span key={k.id} className={styles.tag} data-vote={p.vote}>
          {p.vote === 1 ? `${k.name} eats it` : p.vote === -1 ? `${k.name} won't eat it` : `${k.name}: ${p.note || "her own version"}`}
        </span>
      );
    });
  }

  /** Quick pass: one kid's pick for every meal, three taps per row. */
  function picksList(kid: CrewMember) {
    return (
      <div className={styles.sheet}>
        <div className={styles.cardHead}>
          <div>
            <h3 className="t-heading">{kid.name}&apos;s picks</h3>
            <p className={styles.sub}>
              &quot;Won&apos;t eat it&quot; keeps a meal out of Plan my week. &quot;Own version&quot; still plans it and shows your note to the cook.
            </p>
          </div>
          <button type="button" className={styles.iconBtn} onClick={() => setPicksFor(null)} aria-label="Done">
            <X size={20} aria-hidden />
          </button>
        </div>
        <ul className={styles.picks}>
          {meals.map((m) => {
            const p = pickOf(m.id, kid.id);
            return (
              <li key={m.id} className={styles.pick}>
                <span className={styles.mealName}>{m.name}</span>
                <div className={styles.seg} role="radiogroup" aria-label={`${kid.name} and ${m.name}`}>
                  {([
                    [1, "Eats it"],
                    [0, "Own version"],
                    [-1, "Won't eat"],
                  ] as [1 | 0 | -1, string][]).map(([v, label]) => (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={p?.vote === v}
                      data-v={v}
                      onClick={() => setPick(m, kid.id, p?.vote === v ? null : v, p?.note ?? "")}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {p?.vote === 0 && (
                  <input
                    className="input"
                    aria-label={`What ${kid.name} gets instead of ${m.name}`}
                    placeholder="e.g. plain cheese, or make her a taco"
                    maxLength={80}
                    defaultValue={p.note ?? ""}
                    onBlur={(e) => {
                      if ((e.target.value || "") !== (p.note ?? "")) setPick(m, kid.id, 0, e.target.value);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                    }}
                  />
                )}
              </li>
            );
          })}
        </ul>
        <button type="button" className="btn btn-primary" onClick={() => setPicksFor(null)}>
          Done
        </button>
      </div>
    );
  }

  function dayRow(d: Ymd) {
    const din = dinnerOn(d);
    const meal = din?.recipe_id ? byId.get(din.recipe_id) : undefined;
    const title = meal?.name ?? din?.free_text ?? null;
    const isBusy =
      din?.mood === "busy" || (busyDays.has(d) && din?.mood !== "energy");
    const past = d < today!;
    const cook = crewName(din?.cook_id ?? null);
    const expanded = open === d;
    return (
      <li
        key={d}
        className={styles.dayItem}
        data-today={d === today || undefined}
        data-past={past || undefined}
      >
        <button
          type="button"
          className={styles.dayRow}
          aria-expanded={adult ? expanded : undefined}
          onClick={() => adult && setOpen(expanded ? null : d)}
          disabled={!adult}
        >
          <span className={styles.dayDate}>
            <span className="t-label">{weekdayShort(d)}</span>
            <span className={styles.dayNum}>{fromYmd(d).getDate()}</span>
          </span>
          <span className={styles.dayBody}>
            <span className={title ? styles.mealName : styles.muted}>
              {title ?? (adult ? "Plan dinner" : "Not planned yet")}
            </span>
            <span className={styles.meta}>
              {meal && (
                <span className={styles.effort} data-effort={meal.effort}>
                  {EFFORT_LABEL[meal.effort]}
                </span>
              )}
              {isBusy && <span className={styles.tag}>Busy night</span>}
              {din?.mood === "energy" && (
                <span className={styles.tag}>Got energy</span>
              )}
              {title && cook && <span>{cook} cooking</span>}
              {meal && kidTags(meal).filter((t, i) => t && pickOf(meal.id, kids[i].id)?.vote !== 1)}
              {meal?.thaw && (
                <span className={styles.thaw}>
                  <Snowflake size={13} aria-hidden /> Thaw {meal.thaw} the night
                  before
                </span>
              )}
            </span>
          </span>
        </button>
        {!adult && meal && voteButtons(meal)}
        {expanded && adult && planner(d)}
      </li>
    );
  }

  function planner(d: Ymd) {
    const din = dinnerOn(d);
    const mood = din?.mood ?? null;
    const fits = effortsFor(d, mood, busyDays.has(d), light);
    const sorted = [...meals].sort((a, b) => {
      const fa = fits.includes(a.effort) ? fits.indexOf(a.effort) : 9;
      const fb = fits.includes(b.effort) ? fits.indexOf(b.effort) : 9;
      return fa - fb || a.name.localeCompare(b.name);
    });
    return (
      <div className={styles.planner}>
        <div className={styles.row}>
          <span className="t-label">Tonight is</span>
          <div
            className={styles.seg}
            role="radiogroup"
            aria-label="How's the night looking"
          >
            {(
              [
                [null, "Normal"],
                ["busy", "Busy"],
                ["energy", "Got energy"],
              ] as [Mood | null, string][]
            ).map(([m, label]) => (
              <button
                key={label}
                type="button"
                role="radio"
                aria-checked={mood === m}
                onClick={() => save([entryFor(d, { mood: m })])}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <p className={styles.hint}>
          Good fits: {fits.map((f) => EFFORT_LABEL[f]).join(", ")}
        </p>
        <div className={styles.options}>
          {sorted.map((m) => (
            <button
              key={m.id}
              type="button"
              className={styles.option}
              data-fit={fits.includes(m.effort) || undefined}
              aria-pressed={din?.recipe_id === m.id}
              onClick={() => {
                setOpen(null);
                save([entryFor(d, { recipeId: m.id, freeText: null })]);
              }}
            >
              <span>{m.name}</span>
              <span className={styles.sub}>
                {EFFORT_LABEL[m.effort]}
                {m.thaw ? " · thaw" : ""}
              </span>
            </button>
          ))}
        </div>
        <form
          className={styles.row}
          onSubmit={(e) => {
            e.preventDefault();
            const v = String(
              new FormData(e.currentTarget).get("free") ?? "",
            ).trim();
            if (!v) return;
            setOpen(null);
            save([entryFor(d, { recipeId: null, freeText: v })]);
          }}
        >
          <label className="visually-hidden" htmlFor={`free-${d}`}>
            Something else
          </label>
          <input
            id={`free-${d}`}
            name="free"
            className="input"
            placeholder="Something else: takeout, Grandma's…"
            maxLength={80}
            defaultValue={din?.free_text ?? ""}
          />
          <button className="btn">Set</button>
        </form>
        <div className={styles.row}>
          <label className="t-label" htmlFor={`cook-${d}`}>
            Cook
          </label>
          <select
            id={`cook-${d}`}
            className={`input ${styles.cookSelect}`}
            value={din?.cook_id ?? defaultCook}
            onChange={(e) => save([entryFor(d, { cookId: e.target.value })])}
          >
            {adults.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          {din && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => clear(d)}
            >
              Clear night
            </button>
          )}
        </div>
      </div>
    );
  }

  // ——— Shopping: this week's ingredients ———
  const weekMeals = week
    .map((d) => dinnerOn(d)?.recipe_id)
    .filter((id): id is string => Boolean(id))
    .map((id) => byId.get(id))
    .filter((m): m is Meal => Boolean(m));
  const ingredients = (() => {
    const map = new Map<string, { name: string; for: string[] }>();
    for (const m of weekMeals)
      for (const i of m.ingredients) {
        const k = i.toLowerCase();
        const cur = map.get(k) ?? { name: i, for: [] };
        if (!cur.for.includes(m.name)) cur.for.push(m.name);
        map.set(k, cur);
      }
    return [...map.values()];
  })();

  return (
    <div className={styles.wrap}>
      <p className={styles.status} role="status" aria-live="polite">
        {status ?? ""}
      </p>

      <section className={styles.group} aria-label="This week's dinners">
        <div className={styles.groupHead}>
          <h2 className="t-label">
            Week of{" "}
            {fromYmd(weekStart).toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
            })}
          </h2>
          <div className={styles.shift}>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => setWeekStart(addDays(weekStart, -7))}
              aria-label="Previous week"
            >
              ‹
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => setWeekStart(addDays(weekStart, 7))}
              aria-label="Next week"
            >
              ›
            </button>
          </div>
        </div>

        {adult && (
          <div className={styles.toolbar}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={autoPlan}
              disabled={busy || !meals.length}
            >
              <Wand2 size={18} aria-hidden /> Plan my week
            </button>
            <label className={styles.switch}>
              <input
                type="checkbox"
                checked={light}
                onChange={(e) => {
                  setLight(e.target.checked);
                  try {
                    localStorage.setItem(
                      LIGHT_KEY,
                      e.target.checked ? "1" : "0",
                    );
                  } catch {}
                }}
              />
              <span>Light week</span>
            </label>
            <button
              type="button"
              className="btn"
              onClick={() => setShopping(!shopping)}
              aria-expanded={shopping}
              disabled={!ingredients.length}
            >
              Shopping list
            </button>
          </div>
        )}

        {shopping && adult && (
          <ShoppingSheet
            key={weekStart}
            items={ingredients}
            onClose={() => setShopping(false)}
            onDone={(msg) => {
              setStatus(msg);
              setShopping(false);
            }}
          />
        )}

        <ul className={styles.days}>{week.map(dayRow)}</ul>
        {adult && (
          <p className={styles.hint}>
            Weeknights plan as easy by default. Mark a night{" "}
            <strong>Busy</strong> for crockpot or grab &amp; go, or{" "}
            <strong>Got energy</strong> for a real cook.
            {busyDays.size === 0
              ? " Once the calendar is connected, activity nights get marked for you."
              : ""}
          </p>
        )}
      </section>

      <section className={styles.group} aria-label="Meal bank">
        <div className={styles.groupHead}>
          <h2 className="t-label">Meal bank</h2>
          {adult && meals.length > 0 && kids.map((k) => (
            <button key={k.id} type="button" className="btn" onClick={() => setPicksFor(picksFor === k.id ? null : k.id)} aria-expanded={picksFor === k.id}>
              Set {k.name}&apos;s picks
            </button>
          ))}
          {adult && (
            <button
              type="button"
              className="btn"
              onClick={() =>
                setEditing({
                  input: {
                    name: "",
                    effort: "quick",
                    ingredients: [],
                    steps: "",
                    thaw: "",
                  },
                })
              }
            >
              <Plus size={18} aria-hidden /> New meal
            </button>
          )}
        </div>
        {picksFor && kids.find((k) => k.id === picksFor) && picksList(kids.find((k) => k.id === picksFor)!)}
        {editing && (
          <MealEditor
            key={editing.id ?? "new"}
            initial={editing.input}
            isNew={!editing.id}
            onCancel={() => setEditing(null)}
            onSave={async (input) => {
              const r = await saveMeal(input, editing.id);
              if (!r.ok) return r.error;
              setMeals((cur) =>
                [...cur.filter((m) => m.id !== r.meal.id), r.meal].sort(
                  (a, b) => a.name.localeCompare(b.name),
                ),
              );
              setEditing(null);
              return null;
            }}
          />
        )}
        {meals.length === 0 ? (
          <div className={styles.empty}>
            <div className={`dot-grid ${styles.emptyDots}`} aria-hidden />
            <div className={styles.emptyInner}>
              <p className="t-heading">No meals yet</p>
              <p className="t-small">
                Start with 20 easy family staples (rotisserie chicken night,
                frozen pizza, crockpot chili) and edit from there.
              </p>
              {adult && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    const r = await addStarterMeals();
                    setBusy(false);
                    if (r.ok)
                      setMeals(
                        r.meals.sort((a, b) => a.name.localeCompare(b.name)),
                      );
                    else setStatus("Couldn't add the starter meals.");
                  }}
                >
                  Load starter meals
                </button>
              )}
            </div>
          </div>
        ) : (
          EFFORTS.filter((e) => meals.some((m) => m.effort === e)).map((e) => (
            <div key={e} className={styles.category}>
              <h3 className={styles.catHead}>
                {EFFORT_LABEL[e]}{" "}
                <span className={styles.sub}>· {EFFORT_HINT[e]}</span>
              </h3>
              <ul className={styles.mealList}>
                {meals
                  .filter((m) => m.effort === e)
                  .map((m) => (
                    <li key={m.id}>
                      <details className={styles.meal}>
                        <summary>
                          <span className={styles.mealName}>{m.name}</span>
                          <span className={styles.meta}>
                            {m.thaw && (
                              <span className={styles.thaw}>
                                <Snowflake size={13} aria-hidden /> {m.thaw}
                              </span>
                            )}
                            {kidTags(m)}
                          </span>
                        </summary>
                        {m.ingredients.length > 0 && (
                          <p className={styles.sub}>
                            {m.ingredients.join(" · ")}
                          </p>
                        )}
                        {m.steps && <p className={styles.steps}>{m.steps}</p>}
                        <div className={styles.actions}>
                          {voteButtons(m)}
                          {adult && (
                            <>
                              <button
                                type="button"
                                className="btn btn-ghost"
                                onClick={() =>
                                  setEditing({
                                    id: m.id,
                                    input: {
                                      name: m.name,
                                      effort: m.effort,
                                      ingredients: m.ingredients,
                                      steps: m.steps ?? "",
                                      thaw: m.thaw ?? "",
                                    },
                                  })
                                }
                              >
                                <Pencil size={16} aria-hidden /> Edit
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost"
                                onClick={async () => {
                                  if (!confirm(`Delete "${m.name}"?`)) return;
                                  const r = await deleteMeal(m.id);
                                  if (r.ok)
                                    setMeals((cur) =>
                                      cur.filter((x) => x.id !== m.id),
                                    );
                                  else setStatus("Couldn't delete that meal.");
                                }}
                              >
                                <Trash2 size={16} aria-hidden /> Delete
                              </button>
                            </>
                          )}
                        </div>
                      </details>
                    </li>
                  ))}
              </ul>
            </div>
          ))
        )}
      </section>
    </div>
  );
}

function ShoppingSheet({
  items,
  onClose,
  onDone,
}: {
  items: { name: string; for: string[] }[];
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [skip, setSkip] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const chosen = items.filter((i) => !skip.has(i.name));
  return (
    <div className={styles.sheet}>
      <div className={styles.cardHead}>
        <div>
          <h3 className="t-heading">This week&apos;s ingredients</h3>
          <p className={styles.sub}>Uncheck anything you already have.</p>
        </div>
        <button
          type="button"
          className={styles.iconBtn}
          onClick={onClose}
          aria-label="Close"
        >
          <X size={20} aria-hidden />
        </button>
      </div>
      <ul className={styles.ingredients}>
        {items.map((i) => (
          <li key={i.name}>
            <label className={styles.ingredient}>
              <input
                type="checkbox"
                checked={!skip.has(i.name)}
                onChange={() =>
                  setSkip((cur) => {
                    const n = new Set(cur);
                    if (n.has(i.name)) n.delete(i.name);
                    else n.add(i.name);
                    return n;
                  })
                }
              />
              <span>
                {i.name}
                <span className={styles.sub}> · {i.for.join(", ")}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className={styles.actions}>
        <button
          type="button"
          className="btn btn-primary"
          disabled={!chosen.length || saving}
          onClick={async () => {
            setSaving(true);
            const r = await addIngredients(
              chosen.map((i) => ({
                name: i.name,
                note: `for ${i.for.join(", ")}`.slice(0, 80),
              })),
            );
            setSaving(false);
            onDone(
              r.ok
                ? `Added ${r.added} to Supply Run${chosen.length > r.added ? ` (${chosen.length - r.added} already there)` : ""}.`
                : "Some items didn't save. Check Supply Run and try again.",
            );
          }}
        >
          Add {chosen.length} to Supply Run
        </button>
        <Link className="btn btn-ghost" href="/supply">
          Open Supply Run
        </Link>
        <Link className="btn btn-ghost" href="/supply/print" target="_blank">
          <Printer size={16} aria-hidden /> Print
        </Link>
      </div>
    </div>
  );
}

function MealEditor({
  initial,
  isNew,
  onSave,
  onCancel,
}: {
  initial: MealInput;
  isNew: boolean;
  onSave: (input: MealInput) => Promise<string | null>;
  onCancel: () => void;
}) {
  const [f, setF] = useState({
    ...initial,
    list: initial.ingredients.join("\n"),
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  return (
    <form
      className={styles.sheet}
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        setError(
          await onSave({
            name: f.name,
            effort: f.effort,
            steps: f.steps,
            thaw: f.thaw,
            ingredients: f.list.split(/\n|,/),
          }),
        );
        setSaving(false);
      }}
    >
      <div className={styles.cardHead}>
        <h3 className="t-heading">{isNew ? "New meal" : "Edit meal"}</h3>
        <button
          type="button"
          className={styles.iconBtn}
          onClick={onCancel}
          aria-label="Cancel"
        >
          <X size={20} aria-hidden />
        </button>
      </div>
      <label className={styles.field}>
        <span className="t-label">Name</span>
        <input
          className="input"
          value={f.name}
          onChange={(e) => setF({ ...f, name: e.target.value })}
          maxLength={80}
          required
        />
      </label>
      <fieldset className={styles.effortPick}>
        <legend className="t-label">Effort</legend>
        {EFFORTS.map((e: Effort) => (
          <button
            key={e}
            type="button"
            className={styles.option}
            aria-pressed={f.effort === e}
            onClick={() => setF({ ...f, effort: e })}
          >
            <span>{EFFORT_LABEL[e]}</span>
            <span className={styles.sub}>{EFFORT_HINT[e]}</span>
          </button>
        ))}
      </fieldset>
      <label className={styles.field}>
        <span className="t-label">Thaw from the freezer (optional)</span>
        <input
          className="input"
          value={f.thaw}
          placeholder="chicken, ground beef…"
          onChange={(e) => setF({ ...f, thaw: e.target.value })}
          maxLength={60}
        />
        <span className={styles.sub}>
          You&apos;ll get a reminder at 7pm the night before.
        </span>
      </label>
      <label className={styles.field}>
        <span className="t-label">What to buy (one per line)</span>
        <textarea
          className={`input ${styles.textarea}`}
          rows={5}
          value={f.list}
          onChange={(e) => setF({ ...f, list: e.target.value })}
        />
      </label>
      <label className={styles.field}>
        <span className="t-label">Steps (keep it short)</span>
        <textarea
          className={`input ${styles.textarea}`}
          rows={3}
          value={f.steps}
          maxLength={1000}
          onChange={(e) => setF({ ...f, steps: e.target.value })}
        />
      </label>
      <div className={styles.formFoot}>
        {error ? <p className={styles.error}>{error}</p> : <span />}
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? "Saving…" : "Save meal"}
        </button>
      </div>
    </form>
  );
}
