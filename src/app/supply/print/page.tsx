import { redirect } from "next/navigation";
import { currentActor } from "@/lib/session";
import { supabaseAs } from "@/lib/supabase";
import { SECTIONS, sectionOf, STORES } from "@/lib/galley";
import type { ListItem } from "@/lib/supply";
import { PrintButton } from "./PrintButton";
import styles from "./print.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Grocery list · Waypoint" };

/** The Supply Run, grouped by store and aisle, for paper or PDF. */
export default async function PrintList() {
  const a = await currentActor();
  if (!a) redirect("/");
  const { data } = await supabaseAs(a.token)
    .from("list_items")
    .select("id, name, note, store, section, checked, checked_at, created_at, created_by")
    .eq("list", "supply")
    .eq("checked", false)
    .order("name");
  const items = (data ?? []) as ListItem[];
  const groups = [...STORES.map((s) => ({ id: s.id as string | null, name: s.name })), { id: null, name: "Any store" }]
    .map((g) => ({ ...g, items: items.filter((i) => (i.store ?? null) === g.id || (g.id === null && !STORES.some((s) => s.id === i.store))) }))
    .filter((g) => g.items.length);

  return (
    <main className={styles.page}>
      <header className={styles.head}>
        <div>
          <h1>Grocery list</h1>
          <p>
            {items.length} {items.length === 1 ? "item" : "items"}
          </p>
        </div>
        <PrintButton />
      </header>
      {groups.length === 0 && <p>Nothing on the list.</p>}
      <div className={styles.stores}>
        {groups.map((g) => (
          <section key={g.name} className={styles.store}>
            <h2>{g.name}</h2>
            {SECTIONS.map((sec) => {
              const here = g.items.filter((i) => sectionOf(i) === sec);
              if (!here.length) return null;
              return (
                <div key={sec} className={styles.section}>
                  <h3>{sec}</h3>
                  <ul>
                    {here.map((i) => (
                      <li key={i.id}>
                        <span className={styles.box} aria-hidden />
                        <span>
                          {i.name}
                          {i.note && <span className={styles.note}> ({i.note})</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </main>
  );
}
