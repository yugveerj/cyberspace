# CyberSpace — teammate handoff

This is the starting guide for continuing CyberSpace, especially **Feature 3:
Portfolio Builder** and **Feature 4: Skills Gap Tracker**.

CyberSpace helps cybersecurity students find opportunities, complete career-readiness
activities, submit evidence, and keep track of their progress. The current code is
a working local demo with fictional accounts. It is not the department's deployed system.

## 1. Start in the right folder

The working application is inside **`feature-one/`** in the shared repository.
The name stayed the same after adding the leaderboard and Opportunities draft.
Continue the application there, including Features 3 and 4.

The repository's top-level `frontend/`, `backend/`, and `database/` folders were
initial placeholders. They are not the folders this application runs from.

**Handoff snapshot, October 29, 2026:** this branch includes the working activity,
leaderboard, and Opportunities draft plus this guide. Look for `src/event-import.js`,
`src/opportunities.js`, and `docs/OPPORTUNITIES.md` inside `feature-one/`.
Portfolio and skills-tracker designs below are proposed next work, not finished features.

Check with the team which branch contains everyone's latest work. Ryan and Joeli
may have work on other branches that has not been combined with this copy yet.

## 2. What is already here

| Area | Current behavior |
| --- | --- |
| Feature 1: activities and points | Instructors create/edit/archive activities. Students submit evidence. Instructors approve it or request revisions and choose the awarded points. |
| Feature 2: leaderboard | Uses approved awards, displays aliases within the user's cohort, and gives equal totals equal ranks: 1, 1, 3. |
| Opportunities draft | Instructor CSV upload, private preview, row errors/warnings, exact-duplicate checks, selected publication, student cards, search, and date/type filters. |
| Instructor reporting | Cohort totals and a downloadable CSV report. This is a current snapshot, not a progress-over-time chart. |
| Feature 3: portfolio | Not implemented in this local copy. The proposed starting scope is below. |
| Feature 4: skills gap | Not implemented in this local copy. The proposed starting scope is below. |

An activity and an opportunity are different records. Activities are tasks students
submit for review. Opportunities are events, deadlines, and reminders to discover.
Importing an opportunity does not award points. **Manage activities** currently
uses manual forms; its page does not accept the Opportunities CSV.

## 3. Run the local demo

Install **Node.js 24 or newer**. From the root of your downloaded repository:

```sh
cd feature-one
npm ci
npm run dev
```

Open **http://127.0.0.1:3000**. Keep the terminal open while using the app. Stop it
with **Control+C**. The server does not automatically restart when backend code
changes: stop it and run `npm run dev` again, then refresh the browser.

Use the fictional demo buttons:

- **Maya Chen — Student:** activities, evidence, progress, leaderboard, opportunities.
- **Eli Brooks — Student:** includes an example of approved work.
- **Casey Morgan — Instructor:** activity management, evidence review, reports, CSV import.

The startup script sets up the local database and applies migrations. It supports
native PostgreSQL and a PGlite development fallback; you do not need to separately
set up a SQL server for the standard local demo. The engine choice is remembered.

Data is saved under `.local/`. Each teammate's computer has its own database.
GitHub shares code, not everyone's submissions, uploaded evidence, or point totals.
Use fictional data. Do not delete `.local/` just to solve a port or startup error.

If port 3000 is occupied, stop the other app or, on macOS/Linux, use:

```sh
PORT=3001 npm run dev
```

Changing the web port does not solve a conflict between two local database
launchers. Stop the earlier launcher if it already owns the database port.
Bekha's currently open port-3001 preview is a temporary preview, not a setting
teammates must copy.

## 4. Understand these existing rules first

Try one complete example before editing code:

1. As Casey, create a new activity with clear instructions and 10 default points.
2. As Maya, submit evidence. Her points should remain unchanged while it is pending.
3. As Casey, request a revision. As Maya, send an improved version.
4. As Casey, approve it for 15 points. As Maya, check history, progress, and leaderboard.

The final award is 15, not the default 10. Approval retries do not award again.
Previous submission versions remain saved. Changing default points later does not
rewrite historical awards. Archiving an activity preserves its history and points.

For the event demo, use **Casey → Opportunities → Download sample CSV → Import
events → Preview file → Publish selected opportunities**. The practice CSV uses
fictional examples different from the preloaded cards. Uploading it again shows
exact duplicates. See `docs/OPPORTUNITIES.md` for the full contract and limitations.

## 5. How the application connects

```text
Browser screen → API route → backend functions → database
```

| File/folder, inside feature-one | What to look for |
| --- | --- |
| `public/app.js` | State, navigation, forms, rendering, and the `api()` request helper |
| `public/styles.css` | Existing layout and styling to reuse |
| `src/server.js` | Starts Express and the database connection |
| `src/app.js` | Routes, login middleware, upload handling, and JSON errors |
| `src/service.js` | Activities, submissions, reviews, points, progress, and leaderboard |
| `src/event-import.js` | CSV parsing, familiar header mappings, and row validation |
| `src/opportunities.js` | Import storage, publication, duplicate checks, and event listing |
| `src/security.js` | Role checks, input helpers, and session handling |
| `src/db.js` | Pool, transactions, and the migration runner |
| `migrations/` | Numbered SQL updates; currently 001 and 002 |
| `scripts/dev.js` | Starts the development database, demo data, and web server |
| `test/` | Behavior tests using temporary data |

Keep using plain JavaScript, Express, SQL, and the current frontend. Agree with the
team before changing the application's framework or building a second backend.

The role and student identity come from the login session. The route middleware
sets `req.user`, including `id`, `role`, and `cohort_id`. A cohort means a student group.
Use that identity for ownership checks. Never trust a student ID or role supplied
by a browser to decide whose private records to return or change.

In the existing frontend, `api('/portfolio')` would call `/api/portfolio`.
The helper already adds `/api`, includes cookies, sends the CSRF header on writes,
and throws an error for an unsuccessful response. JSON bodies need
`JSON.stringify(...)`; file uploads use FormData. The Portfolio route in this
example is proposed, not currently available.

## 6. Feature 3 — Portfolio Builder

**Goal:** let a student describe experiences they could later show an employer.
This can include projects, certifications, hackathons, internships, and other work.

Start with a small version:

1. Add **Portfolio** to student navigation.
2. Let the student create an entry with a title, experience type, description,
   skills used, and an optional supporting URL. Dates can be optional.
3. Display the student's entries and let them edit or remove their own entries.
4. Keep entries private to their owner initially. Public sharing is a separate decision.

Example: "Home SOC Lab" → Project → a description of the student's contribution
→ log analysis and incident response skills → link to a write-up or GitHub repo.

### Suggested starting design — not implemented

- A `portfolio_entries` table stores the owner, cohort, entry details, and timestamps.
- The backend derives owner/cohort from `req.user`, not from the submitted form.
- Suggested routes: GET/POST `/api/portfolio`, PATCH/DELETE `/api/portfolio/:id`.
- GET lists the current student's entries. Updates/removals must also check ownership.
- Validate field lengths and allow HTTP/HTTPS supporting URLs without embedded credentials.
- Add a new migration and a small portfolio backend module, then connect the screen.

For the first version, supporting evidence can be a link. Reusing existing private
uploads or adding public profiles/PDF export should be discussed separately.
Do not make existing submission files public just because a portfolio mentions them.

Coordinate skills field names with the Skills Gap developer. A portfolio skill
label is a student's description; it does not automatically certify that skill.
Creating a portfolio entry should not automatically award points.

### Acceptance check

Maya creates an entry, refreshes, and sees it again. She can edit it. Eli cannot
read, change, or delete it by guessing its ID. Instructor access is not assumed;
agree on its purpose and permissions before adding it.

## 7. Feature 4 — Skills Gap Tracker

**Goal:** a student selects a cybersecurity career direction, marks skills they
have developed, and sees the remaining skills in that role's checklist.
The proposal lists this feature as a core deliverable.

Start with a few roles and skill lists approved by Jordan. For example, the team
could propose SOC Analyst, GRC Analyst, and Cloud Security, then ask him to review
the requirements. Do not present an AI-generated role checklist as established truth.

The first workflow should be:

1. Select a career role and save the choice.
2. Show its required skills and short descriptions.
3. Let the student mark/unmark skills as **self-reported**.
4. Show the marked skills, missing skills, and checklist progress after a refresh.

Example: a role requires 5 listed skills. The student marks 3. Display
**3 of 5 skills marked — 60% of this checklist**. This is not a claim that the
student is 60% employable or that an instructor verified their skills.
If a role has no requirements configured, show that clearly instead of dividing by zero.

### Suggested starting design — not implemented

- Career-role records hold the role names and their cohort/audience.
- A skills catalog holds skill names and descriptions.
- Role-to-skill records specify which skills each role requires.
- A saved goal links each student to their selected role.
- Student-to-skill records store that student's self-reported selections.
- Suggested reads: GET `/api/career-roles` and GET `/api/skills/gap`.
- Suggested writes: PUT `/api/skills/goal` with `{roleId}` and
  PUT `/api/skills/:skillId` with `{developed:true}` or `{developed:false}`.
- The server checks role availability, validates IDs/booleans, and uses the signed-in
  student for every saved goal and skill selection. It calculates the checklist counts.

Role/skill administration screens and automatic activity-to-skill mappings can
come later. The first catalog may be added through a reviewed migration or seed.
Only populate approved demo/reference data, not invented student achievements.

### Acceptance check

Maya selects a role and marks two skills. Her selection survives refreshing.
Eli's choices remain separate. Changing a career goal changes the relevant checklist
without accidentally modifying another student or rewriting their submitted work.

## 8. Coordinate before coding

Suggested ownership: one teammate owns the portfolio workflow and its tests;
another owns the skills tracker and its tests. Bekha can review API/database
integration. Ryan can help align the existing data work. Confirm actual owners
with the team rather than assuming this README assigns them.

Agree on these items together:

- The branch everyone should build from and how existing work will be merged.
- The fields for portfolio entries and the mentor-approved career/skill catalog.
- Shared skill terminology and the difference between self-reported and reviewed evidence.
- The JSON request/response names before connecting separate frontend work.
- Migration numbers: do not give two different SQL files the same number.

Add a new numbered SQL migration for each agreed database change. Never rewrite
001 or 002 after they have been applied: the runner checks their contents.
The existing migration test currently expects two migrations; update that expectation
appropriately when adding new ones, while keeping the repeat-run check.

Build in small steps: database → backend rules → API → screen → complete workflow.
Use your own branch from the team's agreed starting point. Keep both package files
together if changing dependencies, and avoid overwriting another person's modules.

## 9. Check and share your work

From the application folder:

```sh
npm run check
npm test
```

At this handoff, 23 automated tests pass using PGlite. The Opportunities upload,
publication, student display, and filtering were also checked in the browser
against the already running native PostgreSQL demo. Starting a separate native
test database was blocked by this coding environment's shared-memory restriction.
Fresh native-database setup and department deployment still need their own validation.

Add meaningful checks for your feature: ownership, persistence, invalid inputs,
and the complete user workflow. Keep existing feature checks passing. Tests use
temporary data, not the saved local demo. Run appropriate tests again after changes.

Before your pull request, include a short description and explain how a teammate
can demonstrate the feature. Include source, new migrations, tests, documentation,
and package-lock changes. Do not commit `.local/`, `node_modules/`, `.env`, generated
credentials, or real student data. The existing ignore files cover these locations.

## 10. Reference documents

- `docs/API.md`: existing login, activity, submission, review, points, and report endpoints.
- `docs/OPPORTUNITIES.md`: event CSV contract, routes, demo steps, and current limitations.
- `docs/HANDOVER.md`: department deployment considerations.
- `docs/YOUR-PART.md`: earlier Feature 1 learning notes; its suggested assignments are historical.

Portfolio and skills APIs described above are a proposed handoff plan, not finished
code. Confirm the final scope and team integration before implementing them.
