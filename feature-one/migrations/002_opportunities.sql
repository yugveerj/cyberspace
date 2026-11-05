-- One upload keeps its checked rows private until an instructor publishes them.
CREATE TABLE opportunity_imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id uuid NOT NULL REFERENCES cohorts(id),
  created_by uuid NOT NULL REFERENCES users(id),
  filename text NOT NULL,
  rows jsonb NOT NULL,
  file_warnings jsonb NOT NULL DEFAULT '[]',
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE opportunities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id uuid NOT NULL REFERENCES cohorts(id),
  import_id uuid NOT NULL REFERENCES opportunity_imports(id),
  row_number integer NOT NULL,
  fingerprint text NOT NULL,
  item_type text NOT NULL CHECK (item_type IN ('event','deadline','reminder')),
  title text NOT NULL,
  organizer text NOT NULL DEFAULT '',
  start_date date NOT NULL,
  end_date date NOT NULL,
  start_time time,
  end_time time,
  time_zone text NOT NULL CHECK (time_zone = 'America/Phoenix'),
  location text NOT NULL DEFAULT '',
  format text NOT NULL DEFAULT '',
  cost text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  why_useful text NOT NULL,
  source_url text NOT NULL,
  registration_url text,
  tags text NOT NULL DEFAULT '',
  is_demo boolean NOT NULL DEFAULT false,
  published_by uuid NOT NULL REFERENCES users(id),
  published_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date),
  CHECK (end_date > start_date OR start_time IS NULL OR end_time IS NULL OR end_time >= start_time),
  UNIQUE (cohort_id, fingerprint),
  UNIQUE (import_id, row_number)
);

CREATE INDEX opportunities_cohort_date_idx ON opportunities(cohort_id,start_date);
CREATE INDEX opportunity_imports_owner_idx ON opportunity_imports(created_by,created_at);
