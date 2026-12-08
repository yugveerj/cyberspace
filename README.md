# CyberSpace

A career readiness website for University of Arizona cybersecurity students. Students earn
points for career activities, track job skills, build a portfolio and find events.
Instructors review the work and follow their cohort.

Capstone project, Fall 2026. Team: Shannon Stoller (PM), Yugveer Jain, Bekha Jamolov,
Ryan Ruiz, Joeli Vakatawa. Advisor: Jordan VanHoy.

Built with Node.js, Express, SQLite (built into Node) and plain HTML, CSS and JavaScript.

## Run it

You need [Node.js 24 or newer](https://nodejs.org) and Git.

Mac, Linux or Windows Command Prompt:

```sh
git clone https://github.com/yugveerj/cyberspace.git && cd cyberspace && npm install && npm run dev
```

Windows PowerShell or the VS Code terminal on Windows:

```powershell
git clone https://github.com/yugveerj/cyberspace.git; cd cyberspace; npm.cmd install; npm.cmd run dev
```

Open http://127.0.0.1:3000 and pick a demo account: Maya Chen or Eli Brooks (students) or
Casey Morgan (instructor). Press Ctrl+C to stop.

Next time, run `npm run dev` from the `cyberspace` folder. Demo data is fake and saved in
`data/`. Delete that folder to start over.

## Features

1. **Point System Tracker:** students submit evidence and instructors award 2–10 points.
2. **Leaderboard:** ranks the cohort by points, using aliases.
3. **Portfolio Builder:** entries, certifications, a roadmap and a downloadable portfolio page.
4. **Skills Gap Tracker:** pick up to 3 of 5 careers and check off the skills you have.
5. **Opportunity Hub:** instructors upload events from a CSV and students mark them.

## Project layout

```
server/          Express server, one file per feature in server/features/
public/          the website
db/migrations/   SQL files, run in order on start
db/seed/         career data CSVs, reloaded on start
test/            tests
docs/            project notes, architecture, API
```

## Working together

1. Pull the latest `main`, then make a branch: `git checkout -b yourname/short-description`.
2. Run `npm run check` and `npm test` before you push.
3. Open a pull request and have a teammate review it.

For database changes, add a new file in `db/migrations/`. Never edit one that is already on
`main`.

Never commit real student data, passwords or `.env` files.
