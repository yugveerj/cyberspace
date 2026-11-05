# How the code fits together

## A request, start to finish

```
browser (public/*.js) → api('/something') → server/app.js route → server/features/*.js → SQLite
```

1. The page calls `api('/me/portfolio')` in `public/app.js`. The helper adds `/api`, sends
   the session cookie, and adds the `X-CSRF-Token` header on writes.
2. `server/app.js` checks the session and sets `req.user` (`id`, `role`, `cohort_id`).
3. A function in `server/features/` checks the input and runs SQL with `db.query(sql, params)`.
4. The result goes back as JSON. Errors are `{ "error": "message" }`.

## Rules for every feature

- **Who is asking comes from `req.user`.** Never trust a student id or role sent by the browser.
- **Students only touch their own rows.** Put `student_id = $1` with `req.user.id` in every query.
- **Instructors only see their own cohort.** Filter by `req.user.cohort_id`.
- **Check input on the server.** Use `text()`, `uuid()`, and `HttpError` from `server/security.js`.
- **Use `$1, $2` placeholders.** Never build SQL by joining user input into a string.
- **Use `transaction(db, async client => { ... })`** when several writes must all succeed or all fail.
  Inside it, use `client.query`, not `db.query`.

## Adding a feature

1. **Table:** add `db/migrations/005_your_feature.sql`. It runs once, on the next start.
2. **Server:** add `server/features/your-feature.js` with the logic and a
   `registerYourFeatureRoutes(app, db)` function. Call it in `server/app.js` next to
   `registerPortfolioRoutes`.
3. **Page:** add a render function (see `public/career.js` for an example), a nav entry in
   `nav()`, and a line in `render()` in `public/app.js`.
4. **Tests:** add `test/your-feature.test.js`. Copy the `before()` setup from
   `test/career-features.test.js`.

## Database

- SQLite file at `data/cyberspace.db`. Open it with [DB Browser for SQLite](https://sqlitebrowser.org/) to look around.
- Ids for app data are random text ids. Career reference data uses whole-number ids from the CSVs.
- Times are stored as UTC text, like `2026-11-05T20:15:00.000Z`.
- True/false values are stored as `1` and `0`.
- Career reference data (`roles`, `skills`, `projects`, `certifications`, `timeline_items`, and more)
  is reloaded from `db/seed/*.csv` on every start. Change the CSV, not the database.

## Tables by feature

| Feature | Tables |
|---|---|
| Accounts | `cohorts`, `users`, `sessions` |
| 1 and 2: Points and leaderboard | `activities`, `submissions`, `reviews`, `activity_credits` |
| 3: Portfolio | `portfolio_entries`, `portfolio_entry_skills`, `portfolio_profiles`, `student_timeline`, `student_certifications` |
| 4: Skills gap | `student_careers`, `student_skills`, `student_gap_notes` |
| 5: Opportunities | `opportunity_imports`, `opportunities`, `student_opportunities` |
| Career data (from CSV) | `roles`, `career_tracks`, `skills`, `role_skills`, `projects`, `certifications`, `courses`, `timeline_items`, `job_examples`, `sources` |
