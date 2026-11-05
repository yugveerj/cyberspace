# CyberSpace

CyberSpace is a career-readiness application for University of Arizona cybersecurity
students. The working local application is in **[feature-one/](feature-one/)**.

Start with the **[teammate handoff README](feature-one/README.md)** for setup,
current behavior, and the proposed Portfolio Builder and Skills Gap Tracker work.

Current local code includes activities/evidence/review/points, the cohort leaderboard,
instructor reporting, and an Opportunities CSV-import draft. Portfolio Builder and
Skills Gap Tracker are not implemented in this local copy yet.

The application uses Node.js 24+, plain JavaScript, Express, and PostgreSQL SQL,
with a local development database launcher and PGlite fallback.

From this repository root:

```sh
cd feature-one
npm ci
npm run dev
```

Open http://127.0.0.1:3000 and use the fictional student/instructor demo buttons.
Each computer has its own local database; GitHub shares the application source.

The top-level backend, frontend, database, docs, and tests folders are initial
placeholders. The current application's source, migrations, tests, and docs are
inside feature-one. Coordinate with the team before moving or merging source.

**Handoff snapshot, October 29, 2026:** this branch includes the Opportunities draft
and teammate guide. Other teammates may have work on separate branches that still
needs integration. Confirm the team's starting branch before adding Features 3 and 4.

Never commit real student data, passwords, local database files, or private .env settings.
