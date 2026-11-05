# CyberSpace

A career readiness site for University of Arizona cybersecurity students. Students earn
points for career activities, track the skills they need for a job, build a portfolio, and
find events. Instructors review evidence and see how their cohort is doing.

Capstone project, Fall 2026. Team: Shannon Stoller (PM), Yugveer Jain, Bekha Jamolov,
Ryan Ruiz, Joeli Vakatawa. Advisor: Jordan VanHoy.

## Run it

You need **Node.js 24 or newer**. Nothing else to install: the database is a single
SQLite file that Node creates for you.

```sh
npm install
npm run dev
```

Open http://127.0.0.1:3000 and pick one of the demo accounts on the sign-in page:

- **Maya Chen** (student)
- **Eli Brooks** (student, has one approved activity)
- **Casey Morgan** (instructor)

All demo data is fake. Your data is saved in `data/` on your own computer and is not
committed to Git. To start over, stop the server and delete `data/`.

`npm run dev` restarts the server when you save a file. Refresh the browser to see changes.

## Features

| # | Feature | Proposal owner | Code |
|---|---|---|---|
| 1 | Point System Tracker. Students submit evidence for activities. Instructors approve it and award 2–10 points. | Shannon | `server/features/activities.js` |
| 2 | Leaderboard. Ranks students in a cohort by points, using aliases. Ties share a rank. | Shannon | `server/features/activities.js` (`leaderboard`) |
| 3 | Portfolio Builder. Entries, a roadmap checklist, certifications, a timeline, and a downloadable portfolio page. | Yugveer | `server/features/portfolio.js`, `public/career.js` |
| 4 | Skills Gap Tracker. Pick up to 3 of 5 careers, check off skills, see what is left. | Yugveer | `server/features/skills-gap.js`, `public/career.js` |
| 5 | Opportunity Hub. Instructors upload a CSV of events. Students browse and mark them. | Yugveer, Shannon | `server/features/opportunities.js`, `server/features/event-import.js` |

Career data (5 careers, 49 skills, projects, certifications, roadmap) comes from the CSV
files in `db/seed/`. Edit those files to change it. They are loaded on every start.

## Project layout

```
server/            Express server
  app.js           routes, sign-in, and error handling
  db.js            SQLite connection, transactions, migrations
  security.js      passwords, sessions, input checks
  seed.js          demo accounts and activities
  features/        one file per feature
public/            the website (plain HTML, CSS, JavaScript, no build step)
  app.js           sign-in, activities, leaderboard, opportunities
  career.js        skills gap and portfolio pages
db/
  migrations/      numbered SQL files, run in order on start
  seed/            career data CSVs and the loader
test/              tests (node:test + supertest)
docs/              how the code fits together, the API, and the CSV import format
scripts/           syntax check and a tool to create real accounts
```

## Stack

Node.js, Express, SQLite (built into Node), and plain browser JavaScript. Tests use
Node's built-in test runner. We picked this so anyone on the team can run the project
with one command and read every part of it.

## Checks

```sh
npm run check   # syntax check
npm test        # all tests, using a temporary database
```

Run both before you push.

## Working on it together

1. Pull `main` first: `git pull`.
2. Make a branch for your change: `git checkout -b yourname/short-description`.
3. Commit, push the branch, and open a pull request into `main`.
4. Someone else on the team reviews it before it is merged.

Keep pull requests small. Add new tables as a new file in `db/migrations/` (for example
`005_something.sql`). Never edit a migration that is already on `main`.
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how to add a feature.

## Privacy

Never commit real student data, passwords, or `.env` files. The demo accounts use
`example.test` emails. Students only see their own work. Instructors only see their own
cohort. Skills in the Skills Gap Tracker are self-reported.

To create a real account: `npm run account:create -- --cohort "Fall 2026" --name "Name" --email you@arizona.edu --role student --alias "Alias"`.
Set `DEMO_MODE=false` in `.env` to turn off the demo accounts.
