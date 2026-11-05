# CyberSpace: what we built

This compares the finished app with the signed proposal (version 5.0, September 25, 2026).
It lists what each feature does, where it differs from the proposal, how it was tested, and
how to demo it.

## How it's built

Node.js, Express, and SQLite, with plain HTML, CSS, and JavaScript in the browser. The
database is one file that the app creates on first start. Anyone on the team can run the app
with one command (see the [README](../README.md)).

Students and instructors sign in with accounts. Students see only their own work. Instructors
see only their own cohort.

## Features

### Feature 1: Point System Tracker (core)

Instructors create activities. Students submit evidence for an activity: a link, a file, or a
written description. The instructor approves it and gives points, or asks for changes.
Points only count once an activity is approved.

| Proposal (Table 2) | Built |
|---|---|
| Activities completed: 0 to no limit | Same |
| Point value: 2 to 10 | Same. Enforced by the app and the database. |
| Only completed activities count | Points are added only when an instructor approves the evidence |
| Total points: 0 to no limit | Same |

Demo activities: certification (8 points), internship (10), hackathon or CTF (7), job or career
fair (5), networking event (4), workshop (3).

### Feature 2: Leaderboard Ranking (core)

Ranks everyone in a cohort by points. Students appear by alias, not by name. Equal points
share a rank (1, 1, 3).

| Proposal (Table 3) | Built |
|---|---|
| Top rank is 1 | Same |
| Same points share a rank | Same |
| Lowest rank is the number of students who have started a task | Every student in the cohort is listed, including students with 0 points |

### Feature 3: Portfolio Builder Roadmap (stretch goal, built)

Students add entries for projects, certifications, internships, hackathons, and other
experience. They can also check off roadmap steps, track 5 certifications, see a timeline, and
download their portfolio as a web page to share. Instructors can view portfolios but not edit
them.

| Proposal (Table 4) | Built |
|---|---|
| Portfolio entries: 0 to no limit | Same |
| Skills per entry: 1 to 10 | Same |
| Description: 1 to 500 characters | Same |
| Supporting link: 0 to 1 per entry | Same. Must be an http or https link. |
| Experience categories: 1 to 5 | 5 categories: project, certification, internship, hackathon, other |

The roadmap has 55 steps from the example career roadmap and workforce study checklist.

### Feature 4: Skills Gap Tracker (core)

Students pick careers, tick the skills they have, and see their percentage and the next 5
skills to work on. A skill a student also lists in a portfolio entry is marked
"In portfolio." Students can keep notes and download their progress. Instructors see each
student's careers and percentages.

| Proposal (Table 5) | Built |
|---|---|
| Career paths: 3 to 5 | 5: SOC Analyst / Incident Response, Cloud Security Analyst, GRC / Risk Analyst, Incident Response Specialist, Security Engineer |
| Skills per career: 5 to 15 | 11 to 14 |
| Skill status: have or don't have | Same. The student ticks each skill themselves. |
| Career readiness: 0% to 100% | Same |
| Careers a student can pick: 1 to 3 | Up to 3 |

The career and skill data lives in CSV files in `db/seed/`, so it can be updated without
changing code.

### Feature 5: Opportunity Hub (stretch goal, built)

Instructors upload events from a CSV file, check a preview, and publish the rows they want.
The app flags bad rows and skips duplicates. Students search and filter events, open the
event page or registration link, and mark each event Interested or Done.

| Proposal (Table 6) | Built |
|---|---|
| Opportunity types: hackathons, job fairs, networking, and more | Each item is an event, deadline, or reminder. The kind of event goes in its title and topics. |
| Point value: 2 to 10 per opportunity | Not built. See below. |
| Status: not completed or completed | Interested, Done, or nothing |

## Differences from the proposal

1. **Opportunities don't give points.** The proposal gave each opportunity a point value.
   We left this out because marking an event Done has no proof attached, so students could give
   themselves points. To earn points for an event, a student submits evidence for the matching
   activity (for example "Attend a job or career fair"), and an instructor approves it.
2. **The leaderboard lists every student in the cohort,** not only those who have started a
   task. Students with 0 points share the last rank.
3. **Opportunity types are event, deadline, and reminder** instead of a list like hackathon or
   job fair. This makes the CSV import simpler. The kind of event still shows in its title and
   topics.
4. **Both stretch goals were built:** the Portfolio Builder and the Opportunity Hub.

## Not included

- Students can't sign themselves up. Accounts are created with `npm run account:create`.
- Published events can't be edited. Fix the CSV and upload it again.
- No email or text reminders.
- The career data, roadmap, and example jobs come from worked examples, not live job postings.

## Testing

33 automated tests run against a temporary database with `npm test`. They cover:

- Sign-in, sessions, and blocking actions from the wrong role or cohort
- Evidence submission, review, and points given exactly once, even with two clicks at once
- Points outside 2 to 10 rejected
- Leaderboard ties and aliases
- CSV import: bad rows, duplicates, and publishing
- Skills gap: the 3-career limit, percentages, and cohort privacy
- Portfolio: every limit from Table 4, and only the owner can edit
- Opportunity marks never change points

User feedback sessions are planned for November 27, 2026 (see the proposal timeline).

## Demo script (about 5 minutes)

Start the app with `npm run dev` and open http://127.0.0.1:3000.

1. **Sign in as Maya (student).** Home shows her points and what she has to do.
2. **Skills gap.** Pick SOC Analyst / Incident Response. Tick a few skills and watch the
   percentage change. Home now shows this career's progress too.
3. **Portfolio.** Add an entry with the skill "Alert triage." Go back to Skills gap and see it
   marked "In portfolio." Download the portfolio page.
4. **Opportunities.** Search for an event and mark it Interested.
5. **Home.** Submit evidence for "Attend a cybersecurity workshop."
6. **Sign out, then sign in as Casey (instructor).** Review shows Maya's submission. Approve
   it for 3 points.
7. **Leaderboard.** Maya now ties Eli at rank 1.
8. **Students.** Open Maya to see her careers and portfolio.
9. **Opportunities.** Download the sample CSV, import it, check the preview, and publish.

To reset the demo, stop the server and delete the `data/` folder.
