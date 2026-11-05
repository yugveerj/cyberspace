CREATE TABLE cohorts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id uuid NOT NULL REFERENCES cohorts(id),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('student', 'instructor')),
  leaderboard_alias text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cohort_id, leaderboard_alias)
);

CREATE TABLE activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id uuid NOT NULL REFERENCES cohorts(id),
  created_by uuid NOT NULL REFERENCES users(id),
  title text NOT NULL CHECK (length(title) BETWEEN 3 AND 120),
  instructions text NOT NULL CHECK (length(instructions) BETWEEN 10 AND 5000),
  default_points integer NOT NULL CHECK (default_points BETWEEN 0 AND 10000),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id uuid NOT NULL REFERENCES activities(id),
  student_id uuid NOT NULL REFERENCES users(id),
  version integer NOT NULL CHECK (version > 0),
  evidence_url text,
  notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 5000),
  file_key text UNIQUE,
  file_name text,
  file_type text,
  file_size integer CHECK (file_size BETWEEN 1 AND 5242880),
  status text NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted', 'needs_revision', 'approved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (activity_id, student_id, version),
  CHECK (evidence_url IS NOT NULL OR file_key IS NOT NULL OR length(trim(notes)) >= 20),
  CHECK ((file_key IS NULL AND file_name IS NULL AND file_type IS NULL AND file_size IS NULL)
    OR (file_key IS NOT NULL AND file_name IS NOT NULL AND file_type IS NOT NULL AND file_size IS NOT NULL))
);

CREATE TABLE reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL UNIQUE REFERENCES submissions(id),
  reviewer_id uuid NOT NULL REFERENCES users(id),
  decision text NOT NULL CHECK (decision IN ('approved', 'needs_revision')),
  feedback text NOT NULL CHECK (length(feedback) BETWEEN 1 AND 5000),
  awarded_points integer CHECK (awarded_points BETWEEN 0 AND 10000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((decision = 'approved' AND awarded_points IS NOT NULL)
    OR (decision = 'needs_revision' AND awarded_points IS NULL))
);

-- A student can receive one award per activity, even across resubmissions.
-- Keeping the awarded value preserves history when default_points changes.
CREATE TABLE activity_credits (
  student_id uuid NOT NULL REFERENCES users(id),
  activity_id uuid NOT NULL REFERENCES activities(id),
  review_id uuid NOT NULL UNIQUE REFERENCES reviews(id),
  awarded_points integer NOT NULL CHECK (awarded_points BETWEEN 0 AND 10000),
  awarded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, activity_id)
);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf_token text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX users_cohort_idx ON users(cohort_id);
CREATE INDEX activities_cohort_idx ON activities(cohort_id);
CREATE INDEX submissions_student_activity_idx ON submissions(student_id, activity_id, version DESC);
CREATE INDEX submissions_activity_idx ON submissions(activity_id);
CREATE INDEX sessions_expiry_idx ON sessions(expires_at);
