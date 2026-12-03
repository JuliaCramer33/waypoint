import { notFound } from "next/navigation";
import { SupplyRun } from "@/app/(ship)/supply/SupplyRun";
import type { ListItem } from "@/lib/supply";

// Development-only preview of Supply Run with sample data (no database, no live sync).
export default function DevSupplyPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  const t = (min: number) => new Date(Date.now() - min * 60000).toISOString();
  const items: ListItem[] = [
    { id: "1", name: "Milk", checked: false, checked_at: null, created_at: t(2), created_by: "a" },
    { id: "2", name: "Goldfish crackers", checked: false, checked_at: null, created_at: t(30), created_by: "b" },
    { id: "3", name: "Chicken thighs", checked: false, checked_at: null, created_at: t(90), created_by: "a", store: "costco", note: "for Baked chicken and rice" },
    { id: "6", name: "Frozen orange chicken", checked: false, checked_at: null, created_at: t(95), created_by: "a", store: "tj" },
    { id: "7", name: "Tortillas", checked: false, checked_at: null, created_at: t(96), created_by: "a", store: "tj", note: "for Tacos, Quesadillas" },
    { id: "8", name: "Paper towels", checked: false, checked_at: null, created_at: t(97), created_by: "b", store: "walmart" },
    { id: "4", name: "Coffee", checked: true, checked_at: t(5), created_at: t(300), created_by: "c" },
    { id: "5", name: "Bananas", checked: true, checked_at: t(10), created_at: t(400), created_by: "b" },
  ];
  return (
    <main style={{ padding: "var(--space-4)", display: "grid", gap: "var(--space-6)" }}>
      <header style={{ display: "grid", gap: "var(--space-1)" }}>
        <p className="t-label">Shopping list</p>
        <h1 className="t-title">Supply Run</h1>
      </header>
      <SupplyRun
        live={false}
        initialItems={items}
        initialUsual={[
          { name: "Eggs", times_added: 9 },
          { name: "Milk", times_added: 8 },
          { name: "Bread", times_added: 6 },
          { name: "Yogurt", times_added: 4 },
          { name: "Apples", times_added: 3 },
        ]}
        crew={{ a: { name: "Julia", color: "violet" }, b: { name: "Sam", color: "green" }, c: { name: "Alex", color: "gold" } }}
      />
    </main>
  );
}
