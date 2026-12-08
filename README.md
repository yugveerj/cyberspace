# CyberSpace

A career readiness website for University of Arizona cybersecurity students. Students earn
points for career activities, track job skills, build a portfolio and find events.
Instructors review the work and follow their cohort.

Capstone project, Fall 2026. Team: Shannon Stoller (PM), Yugveer Jain, Bekha Jamolov,
Ryan Ruiz, Joeli Vakatawa. Advisor: Jordan VanHoy.

Built with Node.js, Express, SQLite (built into Node) and plain HTML, CSS and JavaScript.

## Run it

### 1. Install two free programs (one time only)

- **Node.js:** go to https://nodejs.org, download the **LTS** version and install it.
- **Git:**
  - **Windows:** download it from https://git-scm.com and install it with the default options.
  - **Mac:** you can skip this. Your Mac will offer to install Git the first time it's needed.

### 2. Open a terminal

- **Mac:** press Cmd+Space, type **Terminal** and press Enter.
- **Windows:** click Start, type **PowerShell** and press Enter.

### 3. Copy and paste one line, then press Enter

**Mac:**

```sh
git clone https://github.com/yugveerj/cyberspace.git && cd cyberspace && npm install && npm run dev
```

**Windows:**

```powershell
git clone https://github.com/yugveerj/cyberspace.git; cd cyberspace; npm.cmd install; npm.cmd run dev
```

This downloads the project and starts it. It takes a minute the first time.

### 4. Open it in your browser

Go to http://127.0.0.1:3000 and click a demo account:

- **Maya Chen** or **Eli Brooks** to see the student side
- **Casey Morgan** to see the instructor side

All the data is made up, so feel free to click around.

### Stopping and starting again

- **To stop:** click the terminal window and press Ctrl+C.
- **To start again later:** open a terminal and paste this line:
  - **Mac:** `cd cyberspace && npm run dev`
  - **Windows:** `cd cyberspace; npm.cmd run dev`

If you see "CyberSpace needs Node.js 24 or newer," install the LTS version from
https://nodejs.org, close the terminal and open a new one.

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
