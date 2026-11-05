# Opportunities draft: start here

This is a working local demonstration of Jordan's event-import idea. It uses the
same Node.js, Express, PostgreSQL connection, and plain browser JavaScript as the
rest of CyberSpace. `csv-parse` is the only new application dependency.

## Run and show it

From this application's folder, run `npm install` after pulling these changes,
then `npm run dev`. If the app was already running, stop it with Control+C first.
The existing database migration runner applies the additional tables.

1. Sign in as Maya. Open **Opportunities** in the sidebar. The local demo adds
   three clearly labeled fictional examples, including an unknown time and a deadline.
2. The **My activities** page also has a short **Coming up** preview.
3. Sign out and sign in as Casey. Open **Opportunities** and download the sample CSV.
4. Click **Import events**, select that file, then **Preview file**.
5. The practice file uses different titles/links from the preloaded cards. On the
   first upload, its three fictional examples are ready for review.
6. Review the preview, select the valid rows, check the publication box, and publish.
7. Sign in as Maya and open Opportunities. The published records are now visible.
8. Upload the same CSV again as Casey. Exact repeats are marked as duplicates.

Dates in the downloadable sample are generated relative to the current Arizona
date. Existing demo records are seeded once and retained. Use **All** or **Past**
to view old examples after their dates pass.

## File contract

UTF-8 CSV, one item per row, at most 1 MB and 200 rows.

Required: `title`, `start_date`, `why_useful`, and `source_url` or `registration_url`.

Optional: `item_type`, `end_date`, `start_time`, `end_time`, `time_zone`,
`organizer`, `format`, `location`, `cost`, `description`, `registration_url`, `tags`.

- `item_type` is `event` (default), `deadline`, or `reminder`.
- Dates must use `YYYY-MM-DD`. An empty end date uses the start date.
- Times accept `14:00` or `2:00 PM`; split start/end into separate columns.
- Unknown times may be blank or `TBD`; they display as **Time to be confirmed**.
- This draft expects times already converted to Arizona/MST, as Jordan's prompt requests.
  Use `America/Phoenix` or `MST`. Other time zones are flagged instead of guessed.
- If a time zone is omitted, the preview explicitly warns that Arizona/MST is assumed.
- Include full URLs, not text such as "SANS webinar" that has lost its hyperlink.
- Common aliases such as `Event Name`, `Date`, `Time`, `Website`, and `Why Useful`
  are recognized. Extra columns are listed as unused. There is no mapping editor yet.
- An invalid date, missing required content, or unsafe URL blocks that row.
- Unknown times and past dates produce warnings; they do not invent missing values.

The existing email-style newsletters cannot be imported directly. Jordan needs to
export structured CSV following this contract. General newsletter paragraphs are
not separate event rows.

## How the code connects

1. `src/event-import.js`: read CSV, map familiar headers, normalize values, and
   produce row errors/warnings. It does not publish records or contact AI.
2. `src/opportunities.js`: save private imports, find exact duplicates, publish
   selected records in a transaction, and list cohort events.
3. `src/app.js`: authenticated HTTP routes and the CSV upload limit.
4. `migrations/002_opportunities.sql`: imports and published-opportunity tables.
5. `public/app.js`: upload form, review screen, filters, cards, and the home preview.

Routes:

| Route | Access | Result |
| --- | --- | --- |
| GET `/api/events` | Signed in | `{today, events}` for the user's cohort |
| GET `/api/events/sample.csv` | Instructor | Fictional CSV example |
| GET `/api/events/imports` | Instructor | The user's 20 most recent imports |
| GET `/api/events/imports/:id` | Owning instructor | Private preview with fresh duplicate checks |
| POST `/api/events/import/preview` | Instructor | Multipart `file` -> preview, HTTP 201 |
| POST `/api/events/import/confirm` | Owning instructor | `{importId, rowNumbers, reviewConfirmed:true}` -> `{published, skipped}` |

All POSTs use the existing session cookie and X-CSRF-Token. Students cannot import,
publish, or read private import batches. Published listings stay within the user's cohort.

The server classifies duplicates using normalized title, start date, start time,
and source URL; URL fragments and utm_ tracking parameters are ignored. Repeat
publication is safe. The draft skips duplicates and does not overwrite existing
events. Edited titles/dates/URLs may require manual review to spot near-duplicates.

Validation checks structure and consistency, not real-world truth. Publication
requires the instructor's review acknowledgment; source pages are not fetched or
verified automatically. The example.org links are deliberate fictional placeholders.
Importing an event does not award student points.

## Checks and next steps

Run `npm run check` and `npm test`. Integration tests use temporary databases,
not the saved demo data. Discuss Ryan's existing schema before merging this
independent draft with his work. Possible later additions: a column mapping editor,
record editing/updates, broader audience controls, and additional file formats.
