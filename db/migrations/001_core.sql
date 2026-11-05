-- Accounts, sessions, activities, evidence, reviews, and points.
-- Ids are random UUID-style text. Times are ISO text in UTC.

CREATE TABLE cohorts (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(6)))),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE users (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(6)))),
  cohort_id TEXT NOT NULL REFERENCES cohorts(id),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  email TEXT NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('student', 'instructor')),
  leaderboard_alias TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (cohort_id, leaderboard_alias)
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf_token TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Feature 1: each activity is worth 2-10 points (proposal, Table 2).
CREATE TABLE activities (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(6)))),
  cohort_id TEXT NOT NULL REFERENCES cohorts(id),
  created_by TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL CHECK (length(title) BETWEEN 3 AND 120),
  instructions TEXT NOT NULL CHECK (length(instructions) BETWEEN 10 AND 5000),
  default_points INTEGER NOT NULL CHECK (default_points BETWEEN 2 AND 10),
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE submissions (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(6)))),
  activity_id TEXT NOT NULL REFERENCES activities(id),
  student_id TEXT NOT NULL REFERENCES users(id),
  version INTEGER NOT NULL CHECK (version > 0),
  evidence_url TEXT,
  notes TEXT NOT NULL DEFAULT '' CHECK (length(notes) <= 5000),
  file_key TEXT UNIQUE,
  file_name TEXT,
  file_type TEXT,
  file_size INTEGER CHECK (file_size BETWEEN 1 AND 5242880),
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'needs_revision', 'approved')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (activity_id, student_id, version),
  CHECK (evidence_url IS NOT NULL OR file_key IS NOT NULL OR length(trim(notes)) >= 20),
  CHECK ((file_key IS NULL AND file_name IS NULL AND file_type IS NULL AND file_size IS NULL)
    OR (file_key IS NOT NULL AND file_name IS NOT NULL AND file_type IS NOT NULL AND file_size IS NOT NULL))
);

CREATE TABLE reviews (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(6)))),
  submission_id TEXT NOT NULL UNIQUE REFERENCES submissions(id),
  reviewer_id TEXT NOT NULL REFERENCES users(id),
  decision TEXT NOT NULL CHECK (decision IN ('approved', 'needs_revision')),
  feedback TEXT NOT NULL CHECK (length(feedback) BETWEEN 1 AND 5000),
  awarded_points INTEGER CHECK (awarded_points BETWEEN 2 AND 10),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK ((decision = 'approved' AND awarded_points IS NOT NULL)
    OR (decision = 'needs_revision' AND awarded_points IS NULL))
);

-- One award per student per activity. The awarded value is stored so later edits don't change it.
CREATE TABLE activity_credits (
  student_id TEXT NOT NULL REFERENCES users(id),
  activity_id TEXT NOT NULL REFERENCES activities(id),
  review_id TEXT NOT NULL UNIQUE REFERENCES reviews(id),
  awarded_points INTEGER NOT NULL CHECK (awarded_points BETWEEN 2 AND 10),
  awarded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (student_id, activity_id)
);

CREATE INDEX users_cohort_idx ON users(cohort_id);
CREATE INDEX activities_cohort_idx ON activities(cohort_id);
CREATE INDEX submissions_student_activity_idx ON submissions(student_id, activity_id, version DESC);
CREATE INDEX sessions_expiry_idx ON sessions(expires_at);
