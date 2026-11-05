-- Career reference data. Loaded from db/seed/*.csv on every start.
-- To change it, edit the CSV files, not the database.

CREATE TABLE sources (
  id INTEGER PRIMARY KEY,
  filename TEXT NOT NULL UNIQUE,
  source_kind TEXT,
  is_example INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE career_tracks (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT
);

-- Careers students can pick in the Skills Gap Tracker.
CREATE TABLE roles (
  id INTEGER PRIMARY KEY,
  track_id INTEGER REFERENCES career_tracks(id),
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  source_id INTEGER REFERENCES sources(id),
  source_location TEXT,
  is_example INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE skills (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  category TEXT,
  tip TEXT
);

CREATE TABLE role_skills (
  role_id INTEGER NOT NULL REFERENCES roles(id),
  skill_id INTEGER NOT NULL REFERENCES skills(id),
  evidence_text TEXT,
  PRIMARY KEY (role_id, skill_id)
);

CREATE TABLE job_examples (
  id INTEGER PRIMARY KEY,
  role_id INTEGER REFERENCES roles(id),
  title TEXT NOT NULL,
  description TEXT,
  posting_signals TEXT,
  nice_alignment TEXT,
  portfolio_evidence TEXT,
  source_id INTEGER REFERENCES sources(id),
  source_location TEXT,
  is_live INTEGER NOT NULL DEFAULT 0
);

-- Suggested projects and resource links. role_id is empty for general resources.
CREATE TABLE projects (
  id INTEGER PRIMARY KEY,
  role_id INTEGER REFERENCES roles(id),
  title TEXT NOT NULL,
  description TEXT,
  kind TEXT,
  suggested_evidence TEXT,
  url TEXT,
  source_id INTEGER REFERENCES sources(id),
  is_example INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE certifications (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  provider TEXT,
  target_date TEXT,
  notes TEXT,
  source_id INTEGER REFERENCES sources(id)
);

CREATE TABLE courses (
  id INTEGER PRIMARY KEY,
  code TEXT,
  title TEXT,
  credits INTEGER,
  semester TEXT,
  relevance TEXT,
  source_id INTEGER REFERENCES sources(id)
);

-- Roadmap, study plan, and checklist steps for the Portfolio Builder roadmap.
CREATE TABLE timeline_items (
  id INTEGER PRIMARY KEY,
  kind TEXT,
  category TEXT,
  title TEXT NOT NULL,
  description TEXT,
  start_date TEXT,
  end_date TEXT,
  date_label TEXT,
  status_template TEXT,
  checkpoint TEXT,
  source_id INTEGER REFERENCES sources(id),
  source_location TEXT,
  is_example INTEGER NOT NULL DEFAULT 1
);
