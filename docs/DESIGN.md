# Studyboard: Design Document

**Author:** Bryan Dockstader · **For:** Jared · **Project:** Bryan’s AI Mastermind · **Last updated:** December 8, 2026
**Live app:** https://studyboard-e7t.pages.dev · **Code:** this repository (`main`)

![The Life map, Studyboard's home page](screenshots/map-desktop.png)

---

## 1. Summary

Studyboard is a homework planner and life tracker in one app. It shows what is due and what to work on now, and it also tracks the rest of life: sleep, the gym, food, money, hobbies, faith, a journal and goals. Its home page is a **Life map**: a graph, like Obsidian’s graph view, with me in the middle and a ball for each part of my life. Tapping a ball shows a summary, and tapping again opens that area’s dashboard.

It is a web app that installs on a phone like a normal app, works offline, needs no account, and keeps all personal data on the device. I built it with Claude Code between November 10 and December 8, 2026, in 44 commits.

| | |
| --- | --- |
| App code | about 12,500 lines of TypeScript and React |
| Tests | 346 unit tests and 142 browser tests (desktop and phone sizes), all passing |
| Logic modules | 45 tested modules in `src/domain/` (dates, streaks, planner, budget, push schedule, map layout…) |
| Hosting | Cloudflare Pages (site + small API), a Cloudflare D1 database, and one scheduled Worker |

---

## 2. The problem

My school life and the rest of my life lived in different places:

- **Homework** was spread across every class, with nothing telling me what to work on *right now*.
- **Showing up on time** to devotional, school and class mattered to me, but nothing tracked it.
- **Hobbies, the gym, sleep, food and money** were in separate apps, or not tracked at all.
- I **never saw a heavy week coming** until I was already in it.

Most planners also go stale because typing in every assignment is a chore, and many hide basic features behind paid tiers.

## 3. Goals and non-goals

**Goals** (written before any code, in `docs/BRIEF.md`):

1. See at a glance what is due, what to work on now, and how the week looks.
2. School and life together: one calendar, one dashboard.
3. Fast, offline, no account; my data stays on my device.
4. Pleasant and simple: one-tap actions, no clutter, no guilt.

**Non-goals:** accounts and cloud sync in version 1, replacing the school’s gradebook, medical or financial advice (mood, sleep and money screens say they are self-tracking only), and locking the phone (a web app cannot).

## 4. Who it is for

- **Me first:** a high school student with A/B rotating classes, devotional, hobbies (guitar), the gym and a part-time budget.
- **Classmates in the mastermind**, who can install it from the link. Nothing is shared unless they choose to join the optional Academy leaderboard.

---

## 5. How it was built (process)

I used Claude Code as my engineering partner. I set the goals and made the decisions; Claude researched, proposed, wrote code and tests, and I reviewed and redirected.

```mermaid
timeline
  title Studyboard, Nov 10 to Dec 8, 2026
  Nov 10 : Brief and research : 40 UI prototypes, 3 scoring rounds : Spec, decisions, 7 build phases
  Nov 11-13 : Planner and UI fixes : Live on Cloudflare Pages
  Nov 17 : Daily check-in, sleep, gym : Academy leaderboard : Speak an assignment (voice)
  Nov 24 : My real Centennial classes : My week class grid
  Dec 8 : Food and Money : Push notifications : Trackers, Journal, Goals : Life map home page
```

1. **Brief.** I wrote a one-page “master prompt” with goals, features and rules (`docs/BRIEF.md`).
2. **Research.** Claude surveyed open-source homework and habit trackers on GitHub plus commercial apps (`docs/RESEARCH.md`). We took **ideas only, never code**, and the roadmap says so.
3. **Design by scoring.** Instead of guessing a look, Claude built **40 prototype screens** and I scored them in three rounds (section 6).
4. **Spec and decisions.** A data model and spec (`docs/SPEC.md`) and a decision log of 40 choices with reasons (`docs/DECISIONS.md`).
5. **Seven phases**, each a working app: foundations, assignments, hobbies, planning, insights and game, AI and flashcards, and polish with accessibility tests.
6. **Real use, then iterate.** After using it daily I added what I actually missed: an evening check-in, sleep and gym, voice input, my real class schedule, and later food, money, push notifications and the Life map.

**Rule for every change:** tests for the logic first, keep the app runnable at every commit, and record any judgment call in the decision log.

---

## 6. Designing the interface

### 6.1 Choosing a look by scoring 40 designs
Claude built 40 static prototypes in three rounds. Rounds 1 and 2 were Love / Meh / Hate; round 3 was 0 to 5 with notes (all in `docs/UI-FEEDBACK.md`, prototypes in `docs/prototypes/`).

| Result | Designs | My note |
| --- | --- | --- |
| **5 / 5** | Pulse Chart, Glass Dashboard, Month Heat | “Love this color and style.” |
| **0 / 5** | Terminal, Spreadsheet, Swiss Poster, Ticket Stubs, Now Playing | Terminal: “Horrendous.” |

From the scores we computed a taste profile (dark beat light, tiles and charts beat lists, monospace-heavy screens scored lowest) and picked a direction.

### 6.2 The chosen direction: Cinematic Glass
- **Dark and warm:** near-black background with soft amber, blue and teal glow.
- **Glass used sparingly:** two or three frosted pieces per screen, with solid fallbacks, so text always meets WCAG contrast (4.5:1).
- **Data you can see:** charts, heatmaps and giant numbers instead of long lists.
- **Calm, never alarming:** no red “overdue!” badges; late work just gets warmer and bigger. Streaks forgive one missed day.
- **Type:** Instrument Serif for headlines, Unbounded for big numbers, Manrope for text, JetBrains Mono for tiny labels.

### 6.3 The Life map (Dec 8 redesign)
I wanted the app to feel like Obsidian’s graph view, where each part of life is a ball you can click into.

![A selected area shows its summary and connections](screenshots/map-selected-desktop.png)

- **You** in the middle; a glowing ball per area: School, Reading, Hobbies, Sleep, Gym, Food, Money, Trackers, Journal, Goals, Faith.
- **Smaller balls** for what is inside each area: classes, books, hobbies, trackers, goals, savings goals and countdowns.
- **Links** connect areas that affect each other (Food–Gym, Sleep–School, Money–Goals), and each goal links to the area it belongs to.
- **Size** grows with the last 7 days of activity; a **dashed ring** means that area is on track today.
- **Interaction:** drag balls, pan, wheel or pinch zoom, search, “Fit” and “Tidy”. First tap shows a summary panel; a second tap opens the full dashboard.
- **Accessibility:** every ball is keyboard-focusable with a spoken summary, and a **List** view shows the same information as cards.

The layout is a small force simulation I can test (`src/domain/lifemap.ts`): links pull like springs, balls push each other apart, and everything drifts toward the center. A unit test checks that once it settles, no two balls overlap.

---

## 7. What the app does

| Area | Highlights |
| --- | --- |
| **Map** | Home page; the graph above, a list view, a greeting, and a **Log anything** box (type or speak one sentence; preview, then save). |
| **Today** | What’s next with a countdown, classes today, exam countdown, 14-day workload chart, “Start for 5 minutes” focus timer, evening check-in. |
| **School** | One-sentence quick add (`math ch5 problems due fri 9am ~45m`), **Speak an assignment** by voice, A/B rotating timetables, grades with a “what do I need on the final” calculator, attendance and on-time rates, reading tracker, flashcards with spaced repetition, syllabus import. |
| **Week** | Week and month calendars, and a planner that suggests study blocks before due dates and warns about overloaded days. |
| **Life** | Sleep (bedtime worked back from tomorrow’s first class), Gym (splits, sets, personal records), Food (calories and protein, one-tap repeat foods), Money (budget, daily allowance, savings goals, subscriptions), Trackers (water, steps, scripture study, screen time, weight, custom), Journal (daily prompt, three good things, memories, year in pixels), Goals (steps, dates, someday list, countdowns and birthdays), hobbies with forgiving streaks and heatmaps. |
| **Insights** | Weekly review, workload heatmap, school vs. life balance, best focus hours, mood check-in, optional game layer (XP, badges; never takes anything away), optional Academy leaderboard. |
| **Notifications** | In-app reminders, plus push notifications for the evening check-in and wind-down even when the app is closed. |

---

## 8. Architecture

```mermaid
flowchart LR
  subgraph Phone["Your phone or laptop (installed web app)"]
    UI["React screens<br/>src/features"] --> Domain["Pure logic<br/>src/domain (tested)"]
    UI --> Repo["Repository interface<br/>src/data"]
    Repo --> IDB[("IndexedDB<br/>all personal data")]
    SW["Service worker<br/>offline + push"]
  end
  subgraph Cloudflare
    API["Pages Function /api<br/>src/server"] --> D1[("D1 database<br/>leaderboard + push sign-ups")]
    Cron["Worker, every 5 min<br/>workers/push-cron"] --> D1
  end
  UI -- "opt-in only: weekly score,<br/>push sign-up" --> API
  Cron -- "encrypted push" --> PS["Apple / Google<br/>push service"] --> SW
  UI -. "AI on + own key:<br/>syllabus or voice text" .-> Claude["Anthropic API"]
```

- **Stack:** React, TypeScript and Vite; installable PWA; Dexie over IndexedDB; Cloudflare Pages, D1 and Workers.
- **Layers:** screens (`src/features`) never touch storage directly. They call a small **repository interface** (`src/data/repository.ts`), so IndexedDB could be swapped for SQLite later without touching any screen.
- **Logic is pure and tested** (`src/domain`): dates, streaks, quick-add parsing, schedules and rotations, the study planner, budgets, the push schedule and the map layout are plain functions with unit tests.
- **Dates are stored as local `YYYY-MM-DD` strings**, so daylight saving, travel and midnight never break a streak.
- **Schema upgrades are versioned** (now version 6), so new features add tables without touching anyone’s saved data.

### Data model (main records)
| Record | What it holds |
| --- | --- |
| Course, Assignment, Milestone, StudyBlock | Classes, schedules (weekly, block, A/B), homework with due date, estimate, subtasks and grade |
| Attendance, ClassNote, ReadingItem, Deck/Card/Review | On-time tracking, notes, reading pace, flashcards |
| Hobby, Log, Pause | Hobbies, check-ins, vacation and freezes |
| SleepLog, GymSession, FoodEntry, MoneyEntry | One night, one workout, one food, one purchase or income (money in whole cents) |
| Metric, MetricLog | A tracker (sum or latest value, floor or ceiling goal) and its entries |
| JournalEntry, Goal, LifeEvent | A day’s page, a goal with steps, a countdown or birthday |
| SavingsGoal, Subscription | A savings target with deposits; a recurring charge |
| Settings | Theme, goals, budget, reminder times |

---

## 9. Key design decisions

The full log with 40 entries is in `docs/DECISIONS.md`. The most important:

| Decision | Why |
| --- | --- |
| **Local-first, no accounts** | Privacy, works offline, no server cost. A student’s moods, sleep and money should not live on someone else’s server. |
| **Repository interface over IndexedDB** | Simple and reliable now; swappable later. |
| **Score prototypes instead of guessing a design** | 40 designs and three rounds turned “I’ll know it when I see it” into data. |
| **Calm, no-guilt rules** | Streaks forgive one miss, the game layer never subtracts, overdue is warm not red. Trackers that shame people get abandoned. |
| **Greedy study planner** | Earliest due first, never over the daily time, no tiny scraps. Easy to explain and test. |
| **AI is optional and off by default** | Everything works without it. With your own key, only what you choose (a syllabus, one voice note) is sent, and every AI result is a preview you can edit or discard. |
| **Map as the home page, with a List fallback** | The graph shows how areas connect; the list keeps it usable on small screens and with a screen reader. |
| **Push via the open Web Push standard, no third-party service** | No extra company sees reminder data, and no SDK. |

---

## 10. Privacy and security

- **Personal data never leaves the device** by default: assignments, grades, journal, moods, sleep, food and money all stay in the browser. Backup is a JSON file you download.
- **Academy leaderboard (opt-in):** Google sign-in; only four weekly numbers are uploaded (XP, focus minutes, on-time count, best streak). “Leave and delete my data” removes everything on the server.
- **Push notifications (opt-in):** the server stores only the device’s push address, time zone, check-in time and the next two weeks of wind-down times. It sends only to Apple, Google, Mozilla and Microsoft push services, so the API cannot be abused to make the server contact arbitrary sites. Dead sign-ups are deleted automatically.
- **Secrets:** the push private key exists only as a Cloudflare secret, never in the repository. Session cookies are HttpOnly and Secure, and only a hash of each session token is stored. Cross-site POSTs are blocked and sign-ups are rate-limited.

## 11. Push notifications (how the hardest part works)

```mermaid
sequenceDiagram
  participant App as Studyboard (phone)
  participant API as /api/push
  participant DB as D1
  participant Cron as Worker (every 5 min)
  participant PS as Apple/Google push
  App->>App: Tap "On" in Settings, allow notifications
  App->>API: push address + time zone + check-in time + 2 weeks of wind-down times
  API->>DB: save (only allowed push services)
  Cron->>DB: who is due now? (local time, at most 3 h late, once per day)
  Cron->>PS: encrypted, signed message
  PS->>App: "Daily check-in: How did today go?"
  App->>API: checked in today (skip tonight's reminder)
```

- The check-in is a fixed local time, so it is stored with the time zone and keeps working for weeks. Wind-down depends on tomorrow’s first class (and A/B rotation), so the app sends exact times for the next two weeks whenever it opens.
- Messages are encrypted (RFC 8291) and signed (RFC 8292) using only Web Crypto, so the same code runs on Cloudflare and in tests. The implementation matches the **official RFC test vector byte for byte**.
- iPhone requires the app to be added to the Home Screen (iOS 16.4+).

---

## 12. Testing and quality

- **Unit tests (Vitest), 346:** dates, streaks, quick add, planner, budgets, push schedule (time zones and daylight saving), encryption, and the map layout.
- **API tests:** the server is tested against real SQLite, including sign-up, sending and removing dead devices.
- **Browser tests (Playwright), 142:** core flows on desktop and phone sizes with a fixed clock, plus accessibility checks. The same tests can run against the live site; the newest ones pass there.
- **Every commit:** typecheck, lint, unit and browser tests green before it goes in.
- **Bugs the tests caught before release:** the “add a tracker” panel disappearing after the first tracker, a goal checkbox that did not visibly flip, a broken deploy script, and the phone nav pushing Settings off-screen.

## 13. Use of AI and outside sources

- **Claude Code** wrote most of the code and tests under my direction. I wrote the brief, scored the designs, chose the direction and features, and tested it in daily use.
- **Other projects:** ideas only, credited in `docs/RESEARCH.md`. For example, forgiving streak scoring (Loop Habit Tracker), game rewards without the punishment (Habitica), GitHub-style heatmaps, plain-English homework entry (StudyPlannerAI projects) and A/B timetables (EduPlan). **No code was copied.**
- **Ideas from classmates (Dec 8):** after the class shared repos, I added features inspired by them, written from scratch:
  - **Log anything in one sentence, typed or spoken** (“ate two eggs and toast”, “spent 12 on lunch”, “bench 185 for 8”), sorted into the right place with a preview first. Idea from Ethan Knudson’s [Personal Dashboard](https://github.com/ethanknudson2009-gif/Ethan-s-Personal-Dashboard) voice capture.
  - **Food search** over about 100 common foods, and **Cash App / bank CSV import** with automatic categories. Ideas from Ethan’s food database and Cash App import.
  - **Install banner**, a **name and greeting**, and **life challenges** (journal, food and tracker quests and badges). Ideas from Julian Hammon’s [VIVIT Dashboard](https://github.com/julianhammon/vivit-dashboard) install prompt, first-run name and weekly challenges.
  - Elias Hammon’s [student dashboard](https://github.com/hammonelias-ops/student-dashboard) takes a different route (one private account with email sign-in); I kept Studyboard device-only on purpose.
- **AI inside the app** is optional, off by default, and uses the student’s own API key.

## 14. Limitations and risks

- **No sync between devices yet.** Data lives on one device; backup is manual. The merge rules for sync exist and are tested, but there is no sync server.
- **Push needs a real device check** after each change, since automated tests cannot show an actual notification.
- **Wind-down pushes stop** if the app is not opened for two weeks (the server only knows the next two weeks of times).
- **The map gets busy** with many items; the List view and search are the fallback.
- **Self-reported data:** calories, steps and screen time are whatever you type.

## 15. Future work

1. Sync between phone and laptop (the merge rules are already written and tested).
2. A weekly “life review” across every area, and map links that follow my real patterns (for example, sleep vs. focus).
3. Direct import from Canvas or Google Classroom.
4. Study-with-friends sessions with a shared timer.
5. A semester recap image that covers life, not just school.

## 16. What I learned

- **Scoring options beats guessing.** Rating 40 designs found a look I would not have described up front.
- **Write the rules down.** The brief and the decision log kept a fast project consistent.
- **Tests make big changes safe.** I could redesign the home page and add six new areas in one day because the existing tests told me nothing else broke.
- **Privacy is a design choice, not a feature.** Keeping data on the device shaped everything from storage to notifications.
- **Using AI well is a skill:** being specific about goals, reviewing what comes back, and saying no when it is wrong.

---

*Related documents:* `docs/BRIEF.md` (original brief) · `docs/RESEARCH.md` · `docs/SPEC.md` · `docs/DECISIONS.md` · `docs/UI.md` and `docs/UI-FEEDBACK.md` · `docs/PUSH.md` · `docs/ACADEMY-LEADERBOARD.md` · `README.md`
