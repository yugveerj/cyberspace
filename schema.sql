-- Cybersecurity Hub starter schema (SQLite). No accounts or passwords are preloaded.
CREATE TABLE career_tracks(id INTEGER PRIMARY KEY,name TEXT UNIQUE,description TEXT);

CREATE TABLE certifications(id INTEGER PRIMARY KEY,name TEXT UNIQUE,provider TEXT,target_date TEXT,notes TEXT,source_id INTEGER REFERENCES sources(id));

CREATE TABLE courses(id INTEGER PRIMARY KEY,code TEXT,title TEXT,credits INTEGER,semester TEXT,relevance TEXT,source_id INTEGER REFERENCES sources(id));

CREATE TABLE job_examples(id INTEGER PRIMARY KEY,role_id INTEGER REFERENCES roles(id),title TEXT,description TEXT,posting_signals TEXT,nice_alignment TEXT,portfolio_evidence TEXT,source_id INTEGER REFERENCES sources(id),source_location TEXT,is_live INTEGER DEFAULT 0);

CREATE TABLE opportunities(id INTEGER PRIMARY KEY,title TEXT,event_type TEXT,start_date TEXT,end_date TEXT,location TEXT,description TEXT,registration_url TEXT,verification_status TEXT DEFAULT 'unverified',source_id INTEGER REFERENCES sources(id));

CREATE TABLE portfolio_entries(id INTEGER PRIMARY KEY,student_id INTEGER REFERENCES students(id),title TEXT NOT NULL,experience_type TEXT NOT NULL,description TEXT,started_on TEXT,completed_on TEXT,evidence_url TEXT,status TEXT DEFAULT 'draft',created_at TEXT DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE portfolio_entry_skills(portfolio_entry_id INTEGER REFERENCES portfolio_entries(id),skill_id INTEGER REFERENCES skills(id),PRIMARY KEY(portfolio_entry_id,skill_id));

CREATE TABLE projects(id INTEGER PRIMARY KEY,title TEXT,description TEXT,kind TEXT,suggested_evidence TEXT,source_id INTEGER REFERENCES sources(id),is_example INTEGER DEFAULT 1);

CREATE TABLE role_skills(role_id INTEGER REFERENCES roles(id),skill_id INTEGER REFERENCES skills(id),evidence_text TEXT,PRIMARY KEY(role_id,skill_id));

CREATE TABLE roles(id INTEGER PRIMARY KEY,track_id INTEGER REFERENCES career_tracks(id),name TEXT UNIQUE,description TEXT,source_id INTEGER REFERENCES sources(id),source_location TEXT,is_example INTEGER);

CREATE TABLE skills(id INTEGER PRIMARY KEY,name TEXT UNIQUE,category TEXT);

CREATE TABLE sources(id INTEGER PRIMARY KEY,filename TEXT UNIQUE,source_kind TEXT,is_example INTEGER);

CREATE TABLE student_opportunities(id INTEGER PRIMARY KEY,student_id INTEGER REFERENCES students(id),opportunity_id INTEGER REFERENCES opportunities(id),status TEXT CHECK(status IN ('interested','registered','completed','dismissed')),notes TEXT,UNIQUE(student_id,opportunity_id));

CREATE TABLE student_timeline(id INTEGER PRIMARY KEY,student_id INTEGER REFERENCES students(id),timeline_item_id INTEGER REFERENCES timeline_items(id),status TEXT DEFAULT 'not_started',completed_at TEXT,notes TEXT,UNIQUE(student_id,timeline_item_id));

CREATE TABLE students(id INTEGER PRIMARY KEY,display_name TEXT, username TEXT);

CREATE TABLE timeline_items(id INTEGER PRIMARY KEY,kind TEXT,category TEXT,title TEXT,description TEXT,start_date TEXT,end_date TEXT,date_label TEXT,status_template TEXT,checkpoint TEXT,source_id INTEGER REFERENCES sources(id),source_location TEXT,is_example INTEGER DEFAULT 1);

CREATE UNIQUE INDEX students_username_unique ON students(username);

