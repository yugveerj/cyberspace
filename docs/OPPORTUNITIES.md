# Opportunity Hub (Feature 5)

Jordan asked for a way to load events from a CSV file instead of typing them in.
Instructors upload a CSV, check a preview, and publish the rows they want. Students see the
published events, can search and filter them, and can mark each one **Interested** or
**Completed**. Marking an event never gives points. Points only come from approved activities.

## Try it

1. Sign in as Casey. Open **Opportunities** and choose **Download sample CSV**.
2. Choose **Import events**, pick the file, and choose **Preview file**.
3. Check the rows, tick the confirmation box, and publish.
4. Sign in as Maya. The new events are on the **Opportunities** page.
5. Upload the same file again as Casey. The rows show as duplicates and are skipped.

The demo also loads real upcoming events from `db/seed/upcoming-events.csv`. Update that file to change them.

## CSV format

UTF-8, one event per row, up to 1 MB and 200 rows.

**Required:** `title`, `start_date`, `why_useful`, and either `source_url` or `registration_url`.

**Optional:** `item_type`, `end_date`, `start_time`, `end_time`, `time_zone`, `organizer`,
`format`, `location`, `cost`, `description`, `registration_url`, `tags`.

- `item_type` is `event` (default), `deadline`, or `reminder`.
- Dates are `YYYY-MM-DD`. A blank end date means the same day as the start.
- Times can be `14:00` or `2:00 PM`. Leave blank or write `TBD` if unknown.
- Times must already be Arizona time (`America/Phoenix` or `MST`). Other time zones are rejected.
- Use full links (`https://...`), not just a site name.
- Common header names like `Event Name`, `Date`, `Time`, and `Website` also work.

Rows with a bad date, a missing required field, or an unsafe link are blocked. Past dates
and unknown times only show a warning.

## How duplicates work

Two rows are the same event if they have the same title, start date, start time, and
link (ignoring `utm_` tracking tags). Duplicates are skipped, never overwritten.

## Code

| File | What it does |
|---|---|
| `server/features/event-import.js` | Reads the CSV, maps headers, checks each row |
| `server/features/opportunities.js` | Saves previews, publishes rows, lists events, saves student marks |
| `db/migrations/002_opportunities.sql` | Tables |
| `public/app.js` | Upload form, preview, event cards, filters |

The app checks the file's format, not whether an event is real. The instructor confirms
the details before publishing. Ideas for later: editing a published event, a header
mapping screen, and more file types.
