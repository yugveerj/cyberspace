# CyberSpace

A career readiness site for University of Arizona cybersecurity students. Students earn
points for career activities, track the skills they need for a job, build a portfolio, and
find events. Instructors review evidence and see how their cohort is doing.

Capstone project, Fall 2026. Team: Shannon Stoller (PM), Yugveer Jain, Bekha Jamolov,
Ryan Ruiz, Joeli Vakatawa. Advisor: Jordan VanHoy.

**Stack:** Node.js, Express, SQLite (built into Node), and plain HTML, CSS, and JavaScript.
No build step and no database server to set up.

## Run it

You need **Node.js 24 or newer** and **Git**. The repo is private, so you also need to be
added as a collaborator. Git asks you to sign in to GitHub the first time.

### Mac, Linux, or Windows Command Prompt

First time. This downloads the project, installs it, and starts it:

```sh
git clone https://github.com/yugveerj/cyberspace.git && cd cyberspace && npm install && npm run dev
```

After that, from the `cyberspace` folder:

```sh
npm install && npm run dev
```

### Windows PowerShell (also the VS Code terminal on Windows)

First time:

```powershell
git clone https://github.com/yugveerj/cyberspace.git; cd cyberspace; npm.cmd install; npm.cmd run dev
```

After that, from the `cyberspace` folder:

```powershell
npm.cmd install; npm.cmd run dev
```

PowerShell uses `;` instead of `&&`, and `npm.cmd` instead of `npm` avoids the
"running scripts is disabled on this system" error.

Stop the server with Ctrl+C. If you see "CyberSpace needs Node.js 24 or newer," install the
LTS version from https://nodejs.org and open a new terminal.

Open http://127.0.0.1:3000 and sign in with a demo account:

- **Maya Chen**: student
- **Eli Brooks**: student with one approved activity
- **Casey Morgan**: instructor

All demo data is fake. It is saved in `data/` on your computer and is not committed.
To start over, stop the server and delete `data/`.

The server restarts when you save a file. Refresh the browser to see changes.

## Features

| Feature | What it does | Code |
|---|---|---|
| 1. Point System Tracker | Students submit evidence for activities. Instructors approve it and award 2–10 points. | `server/features/activities.js` |
| 2. Leaderboard | Ranks a cohort by points using aliases. Ties share a rank. | `server/features/activities.js` |
| 3. Portfolio Builder | Entries, a roadmap checklist, certifications, a timeline, and a downloadable portfolio page. | `server/features/portfolio.js`, `public/career.js` |
| 4. Skills Gap Tracker | Pick up to 3 of 5 careers, check off skills, and see what is left. | `server/features/skills-gap.js`, `public/career.js` |
| 5. Opportunity Hub | Instructors upload events from a CSV. Students browse and mark them. | `server/features/opportunities.js`, `server/features/event-import.js` |

Career data (careers, skills, projects, certifications, roadmap) lives in the CSV files in
`db/seed/`. Edit those to change it. They are reloaded every time the server starts.

## Project layout

```
server/          Express server: routes, database, sign-in, and one file per feature
public/          the website
db/migrations/   SQL files, run in order on start
db/seed/         career data CSVs
test/            tests
docs/            what we built vs. the proposal, architecture, API, CSV format
scripts/         syntax check and account creation
```

## Before you push

```sh
npm run check
npm test
```

## Working together

1. `git pull` on `main`.
2. Make a branch: `git checkout -b yourname/short-description`.
3. Push it and open a pull request into `main`.
4. Have a teammate review it before merging.

Keep pull requests small. For new tables, add a new file in `db/migrations/`
(for example `005_something.sql`). Never edit a migration that is already on `main`.
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how to add a feature.

## Privacy

Never commit real student data, passwords, or `.env` files. Students only see their own
work, and instructors only see their own cohort. Skills in the Skills Gap Tracker are
self-reported.

To create a real account (you will be asked for a password):

```sh
npm run account:create -- --cohort "Fall 2026" --name "Name" --email you@arizona.edu --role student --alias "Alias"
```

Set `DEMO_MODE=false` in `.env` to turn off the demo accounts.
