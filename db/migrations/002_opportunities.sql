-- Feature 5: Opportunity Hub. Instructors upload a CSV, preview it, then publish rows.

CREATE TABLE opportunity_imports (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(6)))),
  cohort_id TEXT NOT NULL REFERENCES cohorts(id),
  created_by TEXT NOT NULL REFERENCES users(id),
  filename TEXT NOT NULL,
  rows TEXT NOT NULL,
  file_warnings TEXT NOT NULL DEFAULT '[]',
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE opportunities (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(6)))),
  cohort_id TEXT NOT NULL REFERENCES cohorts(id),
  import_id TEXT NOT NULL REFERENCES opportunity_imports(id),
  row_number INTEGER NOT NULL,
  fingerprint TEXT NOT NULL,
  item_type TEXT NOT NULL CHECK (item_type IN ('event', 'deadline', 'reminder')),
  title TEXT NOT NULL,
  organizer TEXT NOT NULL DEFAULT '',
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  start_time TEXT,
  end_time TEXT,
  time_zone TEXT NOT NULL CHECK (time_zone = 'America/Phoenix'),
  location TEXT NOT NULL DEFAULT '',
  format TEXT NOT NULL DEFAULT '',
  cost TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  why_useful TEXT NOT NULL,
  source_url TEXT NOT NULL,
  registration_url TEXT,
  tags TEXT NOT NULL DEFAULT '',
  is_demo INTEGER NOT NULL DEFAULT 0,
  published_by TEXT NOT NULL REFERENCES users(id),
  published_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (end_date >= start_date),
  CHECK (end_date > start_date OR start_time IS NULL OR end_time IS NULL OR end_time >= start_time),
  UNIQUE (cohort_id, fingerprint),
  UNIQUE (import_id, row_number)
);

-- Students mark opportunities they like or finished. This never awards points.
CREATE TABLE student_opportunities (
  student_id TEXT NOT NULL REFERENCES users(id),
  opportunity_id TEXT NOT NULL REFERENCES opportunities(id),
  status TEXT NOT NULL CHECK (status IN ('interested', 'completed')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (student_id, opportunity_id)
);

CREATE INDEX opportunities_cohort_date_idx ON opportunities(cohort_id, start_date);
CREATE INDEX opportunity_imports_owner_idx ON opportunity_imports(created_by, created_at);
