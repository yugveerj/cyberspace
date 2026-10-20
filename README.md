# Cybersecurity Career Hub — starter database

This is a **starter dataset** for your team's GitHub repository, created from three example documents:

1. `Cybersecurity_Career_Roadmap_Example.docx`
2. `Arizona_Cyber_Workforce_Study_Role_Alignment_Student_Example.pptx`
3. `Arizona_Cyber_Workforce_Study_Phase_1_Student_Checklist.docx`

## Easiest way to use it

1. Upload this entire folder (or copy its contents) into your GitHub repository.
2. Browse **`data/csv/`** in GitHub to preview the information without installing anything.
3. Open **`database/cybersecurity_hub.sqlite`** in [DB Browser for SQLite](https://sqlitebrowser.org/) if you want to browse related tables and run SQL queries.
4. `database/schema.sql` provides the starting SQLite table definitions. Your team can later migrate them to PostgreSQL, MySQL, or another database.

### What's included

| Table | Records | What it contains |
|---|---:|---|
| `career_tracks` | 3 | Three major career tracks |
| `certifications` | 5 | Certification milestones |
| `courses` | 8 | Example university courses |
| `job_examples` | 3 | Three example jobs, posting signals, and evidence suggestions |
| `opportunities` | 2 | Two organization leads (NOT verified upcoming events) |
| `portfolio_entries` | 0 | Empty student portfolio entries |
| `portfolio_entry_skills` | 0 | Empty portfolio-to-skill connections |
| `projects` | 12 | Suggested projects / portfolio evidence |
| `role_skills` | 37 | Connections between job roles and skills |
| `roles` | 6 | Cybersecurity career roles and descriptions |
| `skills` | 37 | Extracted cybersecurity skills |
| `sources` | 3 | Original-document labels and example flags |
| `student_opportunities` | 0 | Empty student event tracking |
| `student_timeline` | 0 | Empty per-student task progress |
| `students` | 0 | Empty student profile starter table (username field) |
| `timeline_items` | 95 | Career roadmap and workforce-study timeline tasks |

## Important notes

- **The source documents are worked examples.** The jobs are not active job postings. Roadmap dates are illustrative; they should be adapted for each student.
- `opportunities.csv` only contains two linked student organizations. It does **not** contain scheduled webinars, workshops, hackathons, or verified registrations.
- The student-specific tables are intentionally empty. No real student accounts, personal data, or passwords are included.
- `students` has a nullable, **unique `username`** column to support a future username-only sign-up flow. This is **not an authentication implementation**. Your backend must securely hash passwords or use another approved authentication method, and enforce access permissions. A username-only public profile does not remove the need for secure login.
- Do **not** commit real student accounts, credentials, or uploaded evidence to GitHub. In production, use a hosted database plus private upload storage and let professors view only students assigned or explicitly shared with them.
- Student completion may be immediate without approval; evidence can be optional or attached, and professors can later review records with read-only permissions.

## Sample SQLite queries

```sql
-- Career roles with their tracks
SELECT roles.name AS role, career_tracks.name AS track, roles.description
FROM roles JOIN career_tracks ON roles.track_id = career_tracks.id;

-- Skills per career role
SELECT roles.name AS role, skills.name AS skill
FROM role_skills
JOIN roles ON role_skills.role_id = roles.id
JOIN skills ON role_skills.skill_id = skills.id
ORDER BY roles.name, skills.name;

-- Timeline in date order
SELECT start_date, end_date, title, category, description, source_location
FROM timeline_items ORDER BY start_date, id;
```

## File layout

```
cybersecurity-hub-starter/
  README.md
  database/
    cybersecurity_hub.sqlite   # populated SQLite database; blank student tables
    schema.sql                 # database structure for developers
  data/
    csv/                       # one easy-to-preview CSV per table
```

Use the CSVs for reviewing and editing seed data; use SQLite when you want to query relationships between the tables. This is a **starting point**, not a finished backend or registration system.
