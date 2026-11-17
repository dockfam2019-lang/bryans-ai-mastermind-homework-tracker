# Plan: Academy leaderboard, sync and study with friends (Phase 2)

Status: steps 1 to 4 are built and live (2026-11-17): sign-in, opt-in, weekly scores, whole school, grade, class and friends boards, class focus challenge, and leave-and-delete. Sign-in switches on once `GOOGLE_CLIENT_ID` is set in `wrangler.toml`. Sync and study with friends are still to do. The schema is in `migrations/`, the API in `src/server/api.ts` (tested against real SQLite in `src/server/api.test.ts`).

## Recommendation: Cloudflare D1 + Pages Functions (Workers)

The app already deploys to Cloudflare Pages, so the backend can live in the same project (`/functions/api/*`) with the same domain, no CORS and one deploy command. Both options would work; Cloudflare fits better here:

| | Cloudflare D1 + Workers | Supabase |
| --- | --- | --- |
| Hosting | Same project and domain as the app | Separate service and URL |
| Database | SQLite (D1), plenty for one school | Postgres, more features than needed |
| Auth | Build it: Google sign-in verified in a Worker, about 150 lines | Built in (Google, email links) |
| Real time (study with friends) | Durable Objects with WebSockets | Realtime channels built in |
| Free tier | 5M reads and 100k writes a day | 500 MB database, pauses after a week idle |
| Lock-in | Low: plain SQL and fetch handlers | Low to medium |

Supabase saves the auth work. Cloudflare keeps everything in one place, never pauses, and Durable Objects are a clean fit for live study rooms. If writing auth is the sticking point, Supabase is a reasonable swap; the data model below works in either.

## What leaves the device

Only for people who opt in, and only:

- Display name (chosen; never the Google name or email unless they type it), grade, and the classes they choose to join.
- One row per week: XP earned, focus minutes, assignments finished on or before the due date, current best streak (hobby or gym).

Never sent: assignment titles, grades or scores, moods, sleep, gym details, notes, attendance, photos. Sync (below) is a separate opt-in because it does send everything.

## Data model (D1)

```sql
users        (id TEXT PK, google_sub TEXT UNIQUE, display_name TEXT, grade INT, created_at INT, deleted_at INT)
sessions     (token_hash TEXT PK, user_id TEXT, expires_at INT)
classes      (id TEXT PK, name TEXT, grade INT, join_code TEXT UNIQUE, created_by TEXT)
class_members(class_id TEXT, user_id TEXT, PRIMARY KEY (class_id, user_id))
friends      (user_id TEXT, friend_id TEXT, status TEXT, PRIMARY KEY (user_id, friend_id))  -- pending | accepted
weekly_scores(user_id TEXT, week TEXT, xp INT, focus_min INT, on_time INT, streak INT, updated_at INT,
              PRIMARY KEY (user_id, week))   -- week = Monday's date, so everyone resets together
challenges   (id TEXT PK, week TEXT, class_a TEXT, class_b TEXT, metric TEXT)  -- metric: focus_min
rate_limits  (user_id TEXT, bucket TEXT, count INT, window_start INT, PRIMARY KEY (user_id, bucket))
```

## API

| Method and path | Purpose |
| --- | --- |
| `POST /api/auth/google` | Verify the Google ID token (signature, audience, expiry), create the user, set an HttpOnly session cookie |
| `POST /api/auth/logout` | End the session |
| `GET/PATCH /api/me` | Profile: display name, grade, opt-in state |
| `DELETE /api/me` | Leave and delete: removes every row for the user at once |
| `PUT /api/scores/:week` | Upload this week's totals (the app recomputes and sends after each check-in) |
| `GET /api/leaderboard?scope=school\|grade\|class:<id>\|friends&week=` | Ranked rows: name, XP, focus, on time, streak |
| `POST /api/classes/join` | Join a class by code |
| `POST /api/friends` and `PATCH /api/friends/:id` | Request and accept friends by display-name code |
| `GET /api/challenges?week=` | Class against class totals |

## Ranking and resets

- Rank by XP for the week. Ties are broken by focus minutes. Grades never appear.
- The week is Monday to Sunday in the school's time zone. Last week stays visible as "last week's top 10", then drops off.
- Views: whole school, my grade, each class I joined, friends only (mutual).
- Team challenges: total focus minutes per class for the week, divided by members who logged anything, so a big class does not win by size.

## Anti-cheat (basic)

- The server recomputes nothing it cannot check, so it caps what is believable: focus at most 16 hours a day and 60 a week, at most 40 on-time assignments a week, XP at most what those caps allow.
- Uploads are rate limited: 30 a day per user. A week can only go up within limits, not jump.
- A week's row is frozen 48 hours after the week ends.
- Moderation: an admin flag hides a user from boards. Display names go through a short block list.

## Sync across devices (same backend, separate opt-in)

- `records (user_id, table, id, updated_at, deleted, json)`, with `GET /api/sync?since=` and `POST /api/sync`.
- Merges last write wins per record by `updatedAt`, which the app's merge rules already do (built and tested in v1).
- This sends all data, so it needs its own clear opt-in screen, and ideally encryption with a key that stays on the user's devices.

## Study with friends (same backend)

- One Durable Object per room. Members connect over WebSocket and see who is focusing, on which course (not the assignment title), and a shared timer.
- Room codes are short-lived. Finished sessions still count only on each person's own device and weekly score.

## Privacy and school considerations

- Students at Centennial Academy may be under 13. Under COPPA that needs verifiable parental consent before collecting personal data, so get school approval first. The leaderboard may need to be limited to students 13 and up, or to run through the school.
- Every account can leave and delete everything at any time from Settings. Deleted means deleted, not hidden.
- Publish a one-page privacy note listing exactly the fields above.

## Build order

1. Auth, profile, opt-in, and delete account.
2. Weekly scores upload and the whole-school board.
3. Grade, class and friends views.
4. Team challenges.
5. Sync (separate opt-in).
6. Study with friends (Durable Objects).

## Open questions

1. Earlier you picked "anyone with the link can join" and sharing daily highlights including gym and sleep. This plan follows the newer requirement instead: opt-in, scores only. Confirm.
2. Who can create classes and challenges: any student, or only you and teachers?
3. Is there a school Google Workspace domain to restrict sign-in to, such as `@centennialacademy.org`?
4. What ages are the students? This decides the consent question above.
