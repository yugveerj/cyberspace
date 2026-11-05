# API

Every route starts with `/api`. Send the session cookie on every request and the
`X-CSRF-Token` header (from sign-in) on every POST, PUT, PATCH, and DELETE.
Errors come back as `{ "error": "message" }`.

Common error codes: 400 bad input, 401 not signed in, 403 wrong role, 404 not found or not
yours, 409 conflict (for example, already submitted), 413 file too big, 415 file type not allowed.

## Sign-in

| Method | Path | Who | Notes |
|---|---|---|---|
| POST | `/auth/login` | Anyone | `{email, password}` → `{user, csrfToken}`. Session lasts 8 hours. |
| GET | `/auth/me` | Signed in | Same shape as login |
| POST | `/auth/logout` | Signed in | |
| GET | `/demo/accounts` | Demo mode only | Demo sign-in buttons |
| GET | `/health` | Anyone | `{status: "ok"}` |

## Feature 1 and 2: activities, points, leaderboard

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/activities` | Signed in | Cohort's activities with the student's latest submission |
| POST | `/activities` | Instructor | `{title, instructions, defaultPoints}`. Points 2–10. |
| PATCH | `/activities/:id` | Instructor | `{title, instructions, defaultPoints, active}` |
| POST | `/submissions` | Student | Form data: `activityId` plus a link (`evidenceUrl`), a file, or `notes` of 20+ characters. Files: PDF, PNG, JPEG, or .txt, up to 5 MB. |
| GET | `/submissions` | Signed in | Students get their own. Instructors get their cohort's. |
| GET | `/submissions/:id/file` | Owner or instructor | Download the evidence file |
| POST | `/submissions/:id/review` | Instructor | `{decision: "approved", feedback, awardedPoints}` or `{decision: "needs_revision", feedback}` |
| GET | `/progress` | Student | Points, approved count, pending, completion % |
| GET | `/leaderboard` | Signed in | `{rank, alias, points, completed, isYou}`. No names or emails. |
| GET | `/cohort/report` | Instructor | Each student's progress |
| GET | `/cohort/report.csv` | Instructor | Same, as a CSV download |

A student gets points for an activity once. Points are stored with the award, so changing an
activity's default points later does not change past awards.

## Feature 3: Portfolio Builder

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/me/portfolio` | Student | `{profile, entries, roadmap, certifications}` |
| POST | `/me/portfolio/entries` | Student | `{title, category, date, description, skills, link}` → `{id}` |
| PUT | `/me/portfolio/entries/:id` | Student (owner) | Same body as POST |
| DELETE | `/me/portfolio/entries/:id` | Student (owner) | |
| PUT | `/me/portfolio/profile` | Student | `{headline, bio}` |
| PUT | `/me/roadmap/:id` | Student | `{done: true or false}` |
| PUT | `/me/certifications/:id` | Student | `{status: "planned", "completed", or null}` |
| GET | `/cohort/portfolios` | Instructor | Read-only portfolios for the cohort |

Entry limits (proposal, Table 4): category is `project`, `certification`, `internship`,
`hackathon`, or `other`. Description up to 500 characters. 1 to 10 skills, each up to 40
characters. Link is optional and must be `http://` or `https://`.

## Feature 4: Skills Gap Tracker

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/careers` | Signed in | Careers with their skills and suggested projects |
| GET | `/resources` | Signed in | General links like campus clubs |
| GET | `/me/skills-gap` | Student | `{selected, checked, evidence, notes, progress}` |
| PUT | `/me/careers` | Student | `{roleIds: [1, 4]}`. Up to 3. |
| PUT | `/me/skills/:id` | Student | `{has: true or false}` |
| PUT | `/me/gap-notes` | Student | `{strengths, gaps, evidence, priorities}`, each up to 1000 characters |
| GET | `/cohort/skills-gap` | Instructor | Each student's careers and readiness % |

`evidence` lists skill ids that the student also named in a portfolio entry.

## Feature 5: Opportunity Hub

See [OPPORTUNITIES.md](OPPORTUNITIES.md) for the CSV format.

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/events` | Signed in | `{today, events}`. Each event has `myStatus` for students. |
| PUT | `/events/:id/mark` | Student | `{status: "interested", "completed", or null}`. Never gives points. |
| GET | `/events/sample.csv` | Instructor | Example CSV |
| POST | `/events/import/preview` | Instructor | Form data with `file` → preview |
| GET | `/events/imports` | Instructor | Your 20 latest uploads |
| GET | `/events/imports/:id` | Instructor (uploader) | Re-open a preview |
| POST | `/events/import/confirm` | Instructor (uploader) | `{importId, rowNumbers, reviewConfirmed: true}` → `{published, skipped}` |
