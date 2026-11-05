# Feature 1 API

All endpoints are under `/api`. JSON errors use `{ "error": "Human-readable explanation" }`. Successful JSON uses the objects described below. No third-party API keys are needed.

## Sign-in and request rules

`POST /auth/login` takes `{ "email": "...", "password": "..." }`. It returns `{ "user": { id, name, email, role, alias, cohort }, "csrfToken": "..." }` and sets an HttpOnly, SameSite=Strict session cookie. Sessions expire after eight hours. Production cookies require HTTPS.

`GET /auth/me` returns the same user/CSRF shape for a valid session. Include cookies with requests and send the returned token as **`X-CSRF-Token`** on every authenticated POST/PATCH. `POST /auth/logout` removes the session. There is no public account registration or role selector: role and cohort come from the database.

## Endpoints

| Method and path | Who | Request/result |
| --- | --- | --- |
| GET `/health` | Public | Database connectivity, `{status:"ok"}` |
| GET `/demo/accounts` | Local demo only | Fictional account shortcuts; absent in normal/production installations |
| GET `/activities` | Signed in | Own cohort's activities, default points, active flag, latest own submission and award |
| POST `/activities` | Instructor | `{title, instructions, defaultPoints}` → `{id}`; creates an active activity |
| PATCH `/activities/:id` | Instructor | Full `{title, instructions, defaultPoints, active}` → `{id}`; own cohort only |
| POST `/submissions` | Student | Multipart form, described below → submission, HTTP 201 |
| GET `/submissions` | Signed in | All own versions for students; own cohort's versions for instructors |
| GET `/submissions/:id` | Authorized owner/instructor | One submission with its review |
| GET `/submissions/:id/file` | Authorized owner/instructor | Private evidence file as an attachment |
| POST `/submissions/:id/review` | Instructor | Review decision below; own cohort only |
| GET `/progress` | Student | `{totalPoints, approved, activeActivities, pending, needsRevision, completionRate, activities}` |
| GET `/leaderboard` | Signed in | Own cohort `{rank, alias, points, completed, isYou}` entries; no names, email, or IDs |
| GET `/cohort/report` | Instructor | Identified students with the progress fields; own cohort only |
| GET `/cohort/report.csv` | Instructor | Downloadable CSV of the report's summary fields |

## Submit evidence

Multipart fields: required `activityId`; optional `notes`, `evidenceUrl`, and one `file`. Provide a valid link, supported file, or at least 20 characters of written evidence. Notes have a 5,000-character maximum. HTTP/HTTPS links cannot contain embedded credentials. The server records links but does not fetch them.

Files: PDF, PNG, JPEG, or UTF-8 `.txt`; at most 5 MB. Signatures are checked for supported formats rather than trusting the browser's MIME label. This is format screening, not malware scanning. Private randomized storage names prevent public URL guessing. Downloads recheck session and ownership/cohort.

Submission JSON includes `id`, `activityId`, `studentId`, `activityTitle`, `studentName`, `defaultPoints`, `version`, `status`, `notes`, `evidenceUrl`, `createdAt`, `isLatest`, optional `file: {name,type,size,url}`, and optional `review: {id,decision,feedback,awardedPoints,reviewerName,createdAt}`.

Only active activities accept new attempts. A pending or approved activity rejects another attempt (409). A revision request allows the next version.

## Review evidence

Approval:

```json
{"decision":"approved","feedback":"Evidence meets the requirements.","awardedPoints":65}
```

Revision request:

```json
{"decision":"needs_revision","feedback":"Add a specific reporting step."}
```

Feedback is required (1–5,000 characters). Awarded points must be an integer from 0 to 10,000 for approval. Each version has one immutable review; changed decisions require a new submitted revision rather than overwriting history. Repeating the exact review by the same reviewer returns `{id,decision,awardedPoints,replayed:true}` without another award. A conflicting second review returns 409.

Approval, status change, and credit creation share a transaction. A database unique key allows one credit per student/activity. Transaction locks serialize submissions and reviews for that pair on native PostgreSQL.

## Progress interpretation

**Points** sum stored awards, including archived activities. **Approved** counts credited activities. **Active completion** is approved active activities divided by all active activities, rounded to a whole percent; no active activities returns 0. **Pending** and **needsRevision** count latest versions. Equal point totals share a competition rank (1, 1, 3).

Typical errors: 400 invalid input, 401 missing/expired session, 403 wrong role/CSRF/origin, 404 unavailable or inaccessible record, 409 state conflict, 413 oversized file, 415 unsupported evidence format, 429 too many login attempts.
