export function NotConfigured() {
  return (
    <main style={{ maxWidth: 520, margin: "0 auto", padding: "var(--space-8) var(--space-4)" }}>
      <p className="t-label">Ship&apos;s systems</p>
      <h1 className="t-hero">Waypoint</h1>
      <p>The database isn&apos;t connected yet. Copy <code>.env.example</code> to <code>.env.local</code>, fill in the Supabase values, and restart.</p>
    </main>
  );
}
