# Studyboard

**Live:** https://studyboard-e7t.pages.dev (installable on your phone; your data stays in your own browser)

A homework planner and hobby tracker in one app. It installs on your phone or laptop as a web app, works offline, needs no account, and keeps your data on your device.

Built for Bryan's AI Mastermind. **Design document: [`docs/DESIGN.md`](docs/DESIGN.md)** (the why, the process, the UI choices and the architecture). The plan, spec, research and design history are in [`ROADMAP.md`](ROADMAP.md) and [`docs/`](docs/).

![Today screen](docs/screenshots/today-desktop.png)

## Run it

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run dev          # open http://localhost:5173
```

The first launch loads sample data (three courses, a week of assignments, a guitar habit) so every screen has something to show. Settings has "Delete all data" to start fresh and "Reload sample data" to bring it back.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server with hot reload |
| `npm test` | Unit tests (Vitest) for all the date, streak, scheduling and parsing logic |
| `npm run e2e` | End-to-end and accessibility tests in Chromium, desktop and phone sizes (Playwright). First run: `npx playwright install chromium` |
| `npm run typecheck` / `npm run lint` | TypeScript and ESLint |
| `npm run build` then `npm run preview` | Production build with the offline service worker, served at http://localhost:4173 |
| `npm run screenshots` | Refreshes the images in `docs/screenshots/` |

To install it as an app, open the production build in Chrome, Edge or Safari and choose "Install" or "Add to Home Screen".

## What it does

**Map** is the home page: an Obsidian-style graph with you in the middle and a glowing ball for each part of life (School, Reading, Hobbies, Sleep, Gym, Food, Money, Trackers, Journal, Goals, Faith), with your classes, books, hobbies, trackers, goals and savings around them. Balls grow with the last week's activity and get a ring when that area is on track today. Drag, zoom, search; tap a ball for a summary and tap again to open its page. A List view shows the same areas as cards.

**Life** now covers Food (calories and protein), Money (budget, savings goals, subscriptions), Trackers (water, steps, scripture study, screen time, weight and your own), a Journal (daily prompt, three good things, memories, year in pixels) and Goals (steps, dates, a someday list, countdowns and birthdays), next to Sleep, Gym and hobbies.

**Log anything** (on the Map and Life pages, or press `l`): type or say one sentence such as “ate two eggs and toast, spent 12 on lunch, drank 3 cups of water” and it is sorted into Food, Money, Trackers, Gym, Journal or School, with a preview before saving. Food has a built-in search of about 100 common foods, and Money imports Cash App or bank CSV exports. Some of these ideas came from classmates’ projects; see the credits in [docs/DESIGN.md](docs/DESIGN.md).

**Push notifications** bring the evening check-in and wind-down reminder even when the app is closed. See [docs/PUSH.md](docs/PUSH.md).

**Today** shows only what matters now: what is next and how long until it is due, classes today, study blocks, an exam countdown, devotional on-time dots, the workload for the next 14 days, what is due soon, and one-tap hobby check-ins. "Start for 5 minutes" opens a focus timer on the next assignment. Three rings (Focus, Life, Rest) fill as the day goes, a "This week, I want to…" list holds up to three weekly intentions, and once you join the Academy leaderboard your rank for the week shows here too. The focus timer can play brown noise, rain or soft static, generated in the browser so it works offline.

**Daily check-in** logs the whole day on one screen in about 30 seconds: tick off finished work and hobbies, mark attendance (it starts at "on time", so you only tap the exceptions) and pick a mood. It opens by itself the first time you open the app after your check-in time (8 pm by default), and Settings can add a repeating calendar event so your phone reminds you even when the app is closed; the event links straight to the check-in.

**School**
- Speak an assignment (School, Speak): talk through the class, what it is, when it is due and the requirements, and it is added as soon as you stop, with the requirements in its notes and steps as subtasks. Uses the browser's speech recognition; with AI on, Claude reads the transcript, otherwise an offline reader does. You can also type or paste.
- Add assignments with one sentence: `math ch5 problems due fri 9am ~45m` fills in the course, date, time and estimate.
- Courses with weekly, block or A/B rotating timetables. Share a course with classmates as a file.
- Grades with custom scales and a "what do I need on the final" calculator.
- Attendance for devotional, school and each class, with on-time rates and how many classes you can still miss.
- Reading tracker (pages a day to finish on time), flashcards with spaced repetition that always come back before the exam, class notes, and a quick-capture inbox.
- Import a syllabus: paste it or pick a .docx, .pptx or .txt file and review what was found before anything is saved.

**Week** has week and month calendars and a Plan tab that suggests study blocks before each due date (accept, move or dismiss), warns about overloaded days, and can put hard work in your best hours.

**Life** has **Sleep** and **Gym**. Sleep is a one-tap morning log (bedtime, wake time and how rested you feel, filled in with your usual times), a bedtime goal worked back from tomorrow's first class with a "wind down by" time and reminder, and the last week of nights. Gym logs a split (push, pull, legs, upper, lower, full body or custom) with exercises, sets, reps and weight, keeps personal records per exercise and celebrates new ones, and has a weekly goal with the same forgiving streak as hobbies. Both also appear in the evening check-in, in the Insights balance chart, and in a "Sleep and your days" card that compares focus time and mood after 7+ hours of sleep once there is enough data. Life also tracks hobbies with flexible goals (every day, certain weekdays, N times a week, or minutes a week). Streaks forgive one missed day, freezes and vacation mode never count against you, and a GitHub-style heatmap keeps every good day visible. Each hobby has stats, a journal, milestones and progress photos.

**Insights** has a weekly review, workload chart and heatmap, a school vs hobby balance chart, a mood check-in with a gentle burnout signal (self-tracking, not medical advice), the hours you focus best, the assignments likely to be hardest and why, and a semester recap image. The optional game layer adds XP, levels, badges, weekly quests and a friends leaderboard, and never takes anything away for a missed day.

**Settings** covers theme, week start, reminders (in the app, plus system notifications if you allow them), tone (gentle, balanced or strict), JSON backup and restore, and calendar (.ics) and CSV import and export.

Keyboard: `Ctrl+K` or `Cmd+K` opens quick actions (also the search button in the top bar): jump anywhere, start focus on any assignment, mark it done, check in on a hobby, log a workout or sleep, or switch theme. `n` new assignment, `t` today, `/` search.

| | |
| --- | --- |
| ![School](docs/screenshots/school-desktop.png) | ![Plan](docs/screenshots/week-plan-desktop.png) |
| ![Life](docs/screenshots/life-desktop.png) | ![Insights](docs/screenshots/insights-desktop.png) |

## Academy leaderboard (optional, online)

Insights, Academy is an opt-in school leaderboard. Sign in with Google, pick a display name, and each week the app uploads four numbers: XP, focus minutes, assignments finished on time and your best current streak. Nothing else leaves the device. Boards cover the whole school, your grade, each class you join (by code) and mutual friends, plus a class focus challenge. Weeks reset every Monday, and "Leave and delete my data" removes everything on the server at once.

The API is a Cloudflare Pages Function (`functions/api/`, code in `src/server/`) on a D1 database (`migrations/`). To run it locally: `npm run build`, then `npx wrangler d1 migrations apply studyboard --local` once, then `npx wrangler pages dev dist --port 8788`. A `.dev.vars` file with `DEV_LOGIN=1` adds a test sign-in that only works on localhost. The browser test for it runs with `ACADEMY_URL=http://127.0.0.1:8788 npx playwright test e2e/academy.spec.ts --project=desktop`. The plan and privacy notes are in [`docs/ACADEMY-LEADERBOARD.md`](docs/ACADEMY-LEADERBOARD.md).

## AI and privacy

Everything works without AI and without the internet. AI is off by default. If you turn it on in Settings and paste your own Anthropic API key, the syllabus importer can also read PDFs and messy syllabi, and assignments can suggest steps. Only what you choose to send goes to Anthropic: that syllabus or that one assignment, today's date and your course names. Every AI result is a preview you can edit or throw away. The key is stored only in your browser and is never part of a backup.

## How it is built

- React, TypeScript and Vite, installed as a PWA with an offline service worker.
- Data lives in IndexedDB (through Dexie) behind a small repository interface, so the storage can be swapped later.
- `src/domain/` holds the logic as pure, tested functions: local dates, streaks, quick-add parsing, schedules and A/B rotations, reminders, workload, the study planner, exam prep, grades, Pomodoro, reading pace, attendance, game rules, balance, difficulty prediction, energy windows, wellbeing, ICS and CSV, flashcards and sharing.
- `src/features/` has one folder per screen; `src/ui/` holds the theme and shared pieces.
- Dates are stored as local `YYYY-MM-DD` strings, so travel, daylight saving changes and midnight never break a streak.
- No network calls except loading the app, the optional AI requests you start yourself, the browser's own speech recognition when you use Speak, and, only after you join the Academy leaderboard, your weekly score. Fonts are bundled.

## Status

All seven phases of the [roadmap](ROADMAP.md) are built: foundations and design system, assignments, hobbies, planning, insights and game, AI and flashcards, and polish. Not built yet, by design: syncing between devices (needs a server; the merge rules exist and are tested), live "study with friends" sessions, and direct Canvas, Google Classroom or Moodle import. See [`docs/DECISIONS.md`](docs/DECISIONS.md) for every choice made along the way.
