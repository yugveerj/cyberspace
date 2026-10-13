# Bekha's Feature 1 learning plan

Your backend is built. Your useful contribution this week is to understand its rules, explain them to the team, and agree on interfaces so everyone's work connects. AI-produced code still needs your team's review and whatever disclosure the course requires.

## Session 1: Follow one submission (45–60 minutes)

1. Start the demo. Sign in as Maya, submit written evidence for an activity, and verify that points remain unchanged while it awaits review.
2. Sign out, sign in as Casey, request a revision, and write specific feedback.
3. Return as Maya, read the feedback, and submit version 2.
4. Approve as Casey with a custom point award. Return as Maya and inspect History, My progress, and Leaderboard.
5. Explain out loud: “Submission is the student's attempt; review is the instructor's decision; credit is the saved point award.”

You have learned the core workflow when you can explain why submitting evidence alone should not award points.

## Session 2: Read the backend (45–60 minutes)

Read `src/app.js` first and find `POST /api/submissions`. Then read `submitEvidence` in `src/service.js`. Trace role check → input validation → cohort/activity check → latest version check → save evidence.

Read `reviewSubmission`. Find the transaction, duplicate-review handling, and `activity_credits` insert. Read `migrations/001_feature_one.sql` and locate `PRIMARY KEY (student_id, activity_id)`. That key is the database's final protection against a second award.

Do not memorize every line. Be able to locate the rule you need to change.

## Session 3: Check the database (30–45 minutes)

Understand these relationships:

```text
cohort → users and activities
student + activity → submission version 1, version 2, ...
submission version → one instructor review
approved student + activity → one credit with the awarded points
```

Run `npm test`. Read the test for approval retry, then change an activity's default points in the demo and verify the student's historical award remains unchanged.

## Suggested team ownership

This is a suggested division, not an assignment sent to your teammates.

| Person | Owns | Concrete deliverable |
| --- | --- | --- |
| Bekha | Database, activity/submission endpoints, version rules | Explain schema, maintain submission API, run backend tests |
| Joeli | Review/approval rules with Bekha | Review decision API, feedback behavior, scoring/retry tests |
| Yugveer | Student evidence experience | Activity list, file/link/text form, revision history |
| Shannon | Instructor interface and scoring usability | Review screen, points input, activity management |
| Ryan | Progress/reporting and integration checks | Progress screen, cohort CSV, repeatable end-to-end demo |

The existing screens are a working reference that each owner can improve. You do not need to own every screen and every rule alone.

## What to agree on before teammates edit

- The shared source repository and Node.js 24+ requirement.
- Activity IDs, default points, instructions, and who supplies real approved activity content.
- Which cohort/instructor/student roles are needed.
- These three states exactly: `submitted`, `needs_revision`, `approved`.
- API field names in `docs/API.md`.
- Proposed optional milestone categories and scoring policy with the sponsor; they are not silently invented in the database.

This week's credible deliverable: demonstrate one complete revision/approval cycle, explain the schema and permissions, review the tests with Joeli, and give the frontend owners the API reference. Report actual work and remaining decisions accurately.
