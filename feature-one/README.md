# CyberSpace — Feature 1

Feature 1 helps students keep track of cybersecurity activities they complete. Students submit evidence of their work, instructors review it, and approved activities earn points.

This version includes working student and instructor screens. It runs locally and comes with fictional accounts and sample activities so we can try the workflow before using real student data.

## What students and instructors can do

Students can view activities and instructions, submit evidence, read instructor feedback, and check their points and progress. Evidence can be a written explanation, a web link, or one PDF, PNG, JPEG, or text file up to 5 MB. Written evidence alone must contain at least 20 characters.

Instructors can create activities, set their default points, review submissions, and either approve the work or ask for changes. They can adjust the points awarded when approving a submission. They can also edit or archive activities and download a CSV progress report for their student group.

An archived activity stops accepting new submissions, but its existing evidence and points remain saved. A student group is called a **cohort** in the code. The leaderboard uses display nicknames, called **aliases**, rather than names or emails.

## How an activity gets completed

1. An instructor adds an activity with instructions and a default point value.
2. A student completes the work and submits evidence.
3. The submission appears as **Awaiting review**. No points are awarded yet.
4. The instructor approves the evidence or requests a revision with feedback.
5. If changes are needed, the student submits another version. Earlier versions and feedback stay in the history.
6. Approval marks the activity completed and adds the instructor's point award to the student's total.

For example, an activity might have a default value of 50 points. After reviewing a student's improved submission, the instructor could award 65 points. The system records one completed activity and one award of 65 points, while keeping both attempts.

Approving the same submission again does not award more points. Editing an activity's default points later also does not change points already earned.

## Start the local demo

You need **Node.js 24 or newer**. Open Terminal in the folder containing this project's `package.json`.

On your first setup, install the required packages:

```sh
npm ci
```

Then start the application:

```sh
npm run dev
```

Open **http://127.0.0.1:3000** in your browser. This address means the application is running on your own computer.

On Bekha's Mac, the project folder is `~/Documents/CyberSpace`. The packages are already installed there. Mac users can also start the project by double-clicking `Start CyberSpace.command`.

Choose one of the demo accounts:

| Account | Role | What to try |
| --- | --- | --- |
| Maya Chen | Student | Submit evidence and check feedback and progress |
| Eli Brooks | Student | View an example of approved work |
| Casey Morgan | Instructor | Create activities, review evidence, and award points |

These are fictional accounts. The demo buttons sign you into those accounts automatically; they are available only when demo mode is enabled.

Press **Control+C** in the terminal to stop the application. Use `npm run dev` to start it again. Your saved work remains on that computer.

Each teammate's local demo has its own database. Sharing the code through GitHub does not automatically share everyone's local submissions or points.

## Try the full workflow

Use a new activity so previous demo work does not get in the way:

1. Sign in as **Casey** and create an activity called “Practice walkthrough,” worth 10 points. Add instructions explaining what evidence is needed.
2. Sign out, enter as **Maya**, and submit a written explanation.
3. Return as **Casey**, open the review queue, and request a revision with specific feedback.
4. Return as **Maya**, read the feedback, and submit an improved version.
5. Return as **Casey** and approve it for 10 points.
6. Return as **Maya** and check History and My progress. Both attempts should be visible, and the points total should increase by 10.

The screens reload data when you perform an action or refresh. They do not currently show another user's changes instantly without reloading.

## Where the work happens

The browser shows the forms and screens. The backend checks permissions, processes submissions, and calculates progress. The database saves the records.

| Location | Responsibility |
| --- | --- |
| `public/` | Student and instructor screens, styling, and browser interactions |
| `src/server.js` | Starts the web backend |
| `src/app.js` | Receives browser requests and checks sign-in and access |
| `src/service.js` | Applies the submission, revision, review, and points rules |
| `src/security.js` | Password, session, and input-checking helpers |
| `src/db.js` | Database connections and transactions |
| `migrations/` | Database setup and update files |
| `scripts/dev.js` | Starts the local database and backend together |
| `test/` | Automated checks for the main workflows |

The account's saved role determines the interface. The backend also checks that role before allowing an action. Students can access their own evidence, and instructors can access evidence within their own cohort. Points come from approved database records, rather than a value chosen by the student's browser.

## Database and department handover

The local launcher supports native PostgreSQL and a development helper called **PGlite**, which runs the PostgreSQL engine locally. The prepared demo used PGlite because this coding environment blocked native PostgreSQL startup. The chosen local database engine is remembered between runs.

Database files and uploaded evidence are kept under `.local/` by default. They remain after a normal restart.

For department deployment, the backend can connect to a standard PostgreSQL server using `DATABASE_URL`. That is the configuration setting containing the database connection information. Hosting, university login, evidence storage, and backups still need to be agreed with the department. The demo shortcuts must be disabled for real users.

The local PGlite connection is intended for fictional development data and is not the final department database setup.

## Check your changes

```sh
npm run check
npm test
```

`npm run check` checks JavaScript syntax. `npm test` checks behavior such as revisions, duplicate point awards, permissions, private files, and data surviving a database restart.

The tests use separate temporary data and do not change your saved demo. They use PGlite by default. Before department deployment, run the tests against native PostgreSQL too, and check behavior with multiple database connections. That native setup could not be verified in this coding environment.

## Share through GitHub

Commit the source code, SQL migrations, tests, documentation, `package.json`, and `package-lock.json`.

Keep these out of the repository:

- `node_modules/`: installed packages that teammates recreate with `npm ci`.
- `.cache/`: temporary files.
- `.local/`: local databases, uploaded evidence, and demo credentials.
- `.env`: private configuration, which may contain passwords.

The project's `.gitignore` already excludes these. Include `.env.example` to show teammates which settings are available without sharing actual credentials.

## What still needs team agreement

This implementation covers activities, evidence, instructor review, points, and progress. We still need to confirm the final Feature 1 wording, approved activity content, scoring policy, and reporting expectations with the team and sponsor.

Separate milestone groups, resume tools, job feeds, AI coaching, and university login are not implemented in this version.

For more detail, see the API reference in `docs/API.md`, the backend learning and suggested team plan in `docs/YOUR-PART.md`, and the handover guide in `docs/HANDOVER.md`.
