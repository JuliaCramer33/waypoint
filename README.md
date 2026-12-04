# Waypoint

Family command center. Course plotted, crew fed.

A private family app — shared shopping list, calendar, workouts, dinners, a personal meal plan and reminders — behind a per-person PIN. One Next.js PWA: phone app, desktop Command Deck, and an always-on counter tablet.

- **Spec:** Waypoint build spec (Claude Docs)
- **Design system:** tokens live in `design/tokens.json`; `npm run tokens` generates `src/app/tokens.css` (runs automatically before `dev` and `build`). Never use raw hex in components.

## Run it locally

```bash
npm install
cp .env.example .env.local   # fill in the Supabase values
npm run dev
```

Apply the schema to your Supabase project from `supabase/migrations/` (Supabase CLI `supabase db push`, or paste into the SQL editor).

## How access works

No accounts or passwords. On first launch the household is created with a passcode and the Captain's profile; the device gets a long-lived token (httpOnly cookie). The Airlock asks who you are and for a 4-digit PIN, checked on the server (scrypt hashes, 5 tries then a 30-second lockout). A good PIN yields a session token signed with the project's JWT secret carrying `household_id`, `member_id` and `member_role`; every table's row-level security policy reads those claims. Hashes and device tokens are only reachable with the service role, on the server.

Other devices join with the household passcode. Tick "shared device" for the counter tablet: it opens on the Bridge (the family's shared home, no PIN), personal views lock and return to the Bridge after a minute untouched, and night hours are set from the gear on the Bridge.

## Layout

| Path | What |
| --- | --- |
| `src/app/setup` | First run: household + Captain, or join with passcode |
| `src/app/airlock` | Profile picker + PIN pad |
| `src/app/(ship)/*` | Sections behind the Airlock, inside the shell (tab bar on phones, sidebar on desktop, quick-add everywhere) |
| `src/lib/session.ts` | Device and PIN sessions, Supabase token signing |
| `supabase/migrations` | Schema + RLS |
| `public/sw.js` | Service worker: shell cache; only shared sections cached for offline |

## Build phases

1. Foundation ✅
2. Supply Run + quick add ✅
3. Captain's Log, Command Deck, Counter display (Bridge) and the Flight Plan views ✅
4. Duty Roster: to-dos, chores (with XP), homework ✅
5. Training Sims ✅
6. Galley ✅
7. Rations ✅ (private per person: food library, tap logging, protein/fiber/water, bento box)
8. Ship's Alerts + push ✅ (scheduler: Supabase pg_cron every 5 min → /api/push/tick on the public domain; push keys live in app_secrets, the tick secret in Vault)
9. Flight Plan Google Calendar sync, day suggestions, Google Tasks
10. Crew

Later, parked: Comms (a talk-or-type assistant).

Dev previews with sample data (not in production): `/dev/supply`, `/dev/deck?view=log|kid|plan|duties|sims|sims-empty|galley|galley-kid|galley-empty|bridge`.
