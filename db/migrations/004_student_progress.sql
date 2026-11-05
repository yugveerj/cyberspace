-- Per-student data for the Skills Gap Tracker (Feature 4) and Portfolio Builder (Feature 3).

-- Feature 4: up to 3 careers per student (enforced in code).
CREATE TABLE student_careers (
  student_id TEXT NOT NULL REFERENCES users(id),
  role_id INTEGER NOT NULL REFERENCES roles(id),
  added_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (student_id, role_id)
);

-- A row means the student says they have this skill.
CREATE TABLE student_skills (
  student_id TEXT NOT NULL REFERENCES users(id),
  skill_id INTEGER NOT NULL REFERENCES skills(id),
  checked_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (student_id, skill_id)
);

CREATE TABLE student_gap_notes (
  student_id TEXT PRIMARY KEY REFERENCES users(id),
  strengths TEXT NOT NULL DEFAULT '' CHECK (length(strengths) <= 1000),
  gaps TEXT NOT NULL DEFAULT '' CHECK (length(gaps) <= 1000),
  evidence TEXT NOT NULL DEFAULT '' CHECK (length(evidence) <= 1000),
  priorities TEXT NOT NULL DEFAULT '' CHECK (length(priorities) <= 1000),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Feature 3: limits come from the proposal, Table 4.
CREATE TABLE portfolio_entries (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(6)))),
  student_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 100),
  category TEXT NOT NULL CHECK (category IN ('project', 'certification', 'internship', 'hackathon', 'other')),
  entry_date TEXT NOT NULL,
  description TEXT NOT NULL CHECK (length(description) BETWEEN 1 AND 500),
  link TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Skills are free text so students can name anything. 1-10 per entry (enforced in code).
CREATE TABLE portfolio_entry_skills (
  entry_id TEXT NOT NULL REFERENCES portfolio_entries(id) ON DELETE CASCADE,
  skill TEXT NOT NULL CHECK (length(skill) BETWEEN 1 AND 40),
  PRIMARY KEY (entry_id, skill)
);

CREATE TABLE portfolio_profiles (
  student_id TEXT PRIMARY KEY REFERENCES users(id),
  headline TEXT NOT NULL DEFAULT '' CHECK (length(headline) <= 120),
  bio TEXT NOT NULL DEFAULT '' CHECK (length(bio) <= 500)
);

-- Roadmap steps and certifications a student has finished.
CREATE TABLE student_timeline (
  student_id TEXT NOT NULL REFERENCES users(id),
  timeline_item_id INTEGER NOT NULL REFERENCES timeline_items(id),
  completed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (student_id, timeline_item_id)
);

CREATE TABLE student_certifications (
  student_id TEXT NOT NULL REFERENCES users(id),
  certification_id INTEGER NOT NULL REFERENCES certifications(id),
  status TEXT NOT NULL CHECK (status IN ('planned', 'completed')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (student_id, certification_id)
);

CREATE INDEX portfolio_entries_student_idx ON portfolio_entries(student_id, entry_date);
