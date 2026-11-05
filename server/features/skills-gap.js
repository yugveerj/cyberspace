// Feature 4: Skills Gap Tracker.
// Students pick up to 3 careers, check off skills they have, and see what is left.
import { transaction } from '../db.js';
import { HttpError, requireRole } from '../security.js';

export const MAX_CAREERS = 3;
const NOTE_FIELDS = ['strengths', 'gaps', 'evidence', 'priorities'];

function wholeNumber(value, label) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw new HttpError(400, `${label} must be a valid id.`);
  return n;
}

export async function listCareers(db) {
  const roles = (await db.query(`SELECT r.id, r.name, r.description, t.name AS track
    FROM roles r LEFT JOIN career_tracks t ON t.id = r.track_id ORDER BY r.id`)).rows;
  const skills = (await db.query(`SELECT rs.role_id, s.id, s.name, s.category, s.tip
    FROM role_skills rs JOIN skills s ON s.id = rs.skill_id ORDER BY rs.role_id, s.id`)).rows;
  const projects = (await db.query(`SELECT id, role_id, title, description, kind, url
    FROM projects ORDER BY id`)).rows;
  return roles.map(r => ({
    ...r,
    skills: skills.filter(s => s.role_id === r.id).map(({ role_id, ...s }) => s),
    projects: projects.filter(p => p.role_id === r.id).map(({ role_id, ...p }) => p),
  }));
}

// Links and clubs that are not tied to one career.
export async function listResources(db) {
  return (await db.query("SELECT id, title, description, url FROM projects WHERE role_id IS NULL ORDER BY id")).rows;
}

// Skill ids the student has named in a portfolio entry (matched by name).
async function evidenceSkillIds(db, studentId) {
  const { rows } = await db.query(`SELECT DISTINCT s.id FROM portfolio_entry_skills ps
    JOIN portfolio_entries e ON e.id = ps.entry_id
    JOIN skills s ON lower(s.name) = lower(ps.skill)
    WHERE e.student_id = $1`, [studentId]);
  return rows.map(r => r.id);
}

export async function skillsGap(db, studentId) {
  const careers = await listCareers(db);
  const selected = (await db.query('SELECT role_id FROM student_careers WHERE student_id=$1 ORDER BY added_at', [studentId])).rows.map(r => r.role_id);
  const checked = (await db.query('SELECT skill_id FROM student_skills WHERE student_id=$1', [studentId])).rows.map(r => r.skill_id);
  const evidence = await evidenceSkillIds(db, studentId);
  const notesRow = (await db.query('SELECT * FROM student_gap_notes WHERE student_id=$1', [studentId])).rows[0];
  const notes = Object.fromEntries(NOTE_FIELDS.map(f => [f, notesRow?.[f] ?? '']));
  const progress = careers.filter(c => selected.includes(c.id)).map(c => {
    const have = c.skills.filter(s => checked.includes(s.id));
    const missing = c.skills.filter(s => !checked.includes(s.id));
    return {
      id: c.id, name: c.name, track: c.track,
      total: c.skills.length, have: have.length,
      percent: c.skills.length ? Math.round(have.length / c.skills.length * 100) : 0,
      nextSkills: missing.slice(0, 5),
    };
  });
  return { selected, checked, evidence, notes, progress };
}

export async function setCareers(db, studentId, roleIds) {
  if (!Array.isArray(roleIds)) throw new HttpError(400, 'Send a list of career ids.');
  const ids = [...new Set(roleIds.map(id => wholeNumber(id, 'Career')))];
  if (ids.length > MAX_CAREERS) throw new HttpError(400, `Pick up to ${MAX_CAREERS} careers.`);
  await transaction(db, async client => {
    for (const id of ids) {
      if (!(await client.query('SELECT 1 FROM roles WHERE id=$1', [id])).rowCount) throw new HttpError(404, 'Career not found.');
    }
    const current = (await client.query('SELECT role_id FROM student_careers WHERE student_id=$1', [studentId])).rows.map(r => r.role_id);
    for (const id of current) {
      if (!ids.includes(id)) await client.query('DELETE FROM student_careers WHERE student_id=$1 AND role_id=$2', [studentId, id]);
    }
    for (const id of ids) {
      if (!current.includes(id)) await client.query('INSERT INTO student_careers (student_id, role_id) VALUES ($1, $2)', [studentId, id]);
    }
  });
}

export async function setSkill(db, studentId, skillId, has) {
  const id = wholeNumber(skillId, 'Skill');
  if (typeof has !== 'boolean') throw new HttpError(400, 'has must be true or false.');
  if (!(await db.query('SELECT 1 FROM skills WHERE id=$1', [id])).rowCount) throw new HttpError(404, 'Skill not found.');
  if (has) await db.query('INSERT INTO student_skills (student_id, skill_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [studentId, id]);
  else await db.query('DELETE FROM student_skills WHERE student_id=$1 AND skill_id=$2', [studentId, id]);
}

export async function saveNotes(db, studentId, body) {
  const values = NOTE_FIELDS.map(f => {
    const v = body?.[f] ?? '';
    if (typeof v !== 'string' || v.length > 1000) throw new HttpError(400, `${f} must be text up to 1000 characters.`);
    return v;
  });
  await db.query(`INSERT INTO student_gap_notes (student_id, strengths, gaps, evidence, priorities, updated_at)
    VALUES ($1, $2, $3, $4, $5, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    ON CONFLICT (student_id) DO UPDATE SET strengths=excluded.strengths, gaps=excluded.gaps,
      evidence=excluded.evidence, priorities=excluded.priorities, updated_at=excluded.updated_at`, [studentId, ...values]);
}

// Instructor view: each student's chosen careers and readiness.
export async function cohortSkillsGap(db, user) {
  requireRole(user, 'instructor');
  const students = (await db.query(`SELECT id, name FROM users WHERE cohort_id=$1 AND role='student' AND active ORDER BY name`, [user.cohort_id])).rows;
  return Promise.all(students.map(async s => ({ id: s.id, name: s.name, careers: (await skillsGap(db, s.id)).progress })));
}

export function registerSkillsGapRoutes(app, db) {
  const student = (req, _res, next) => { requireRole(req.user, 'student'); next(); };
  app.get('/api/careers', async (_req, res) => res.json(await listCareers(db)));
  app.get('/api/resources', async (_req, res) => res.json(await listResources(db)));
  app.get('/api/me/skills-gap', student, async (req, res) => res.json(await skillsGap(db, req.user.id)));
  app.put('/api/me/careers', student, async (req, res) => {
    await setCareers(db, req.user.id, req.body?.roleIds);
    res.json(await skillsGap(db, req.user.id));
  });
  app.put('/api/me/skills/:id', student, async (req, res) => {
    await setSkill(db, req.user.id, req.params.id, req.body?.has);
    res.json(await skillsGap(db, req.user.id));
  });
  app.put('/api/me/gap-notes', student, async (req, res) => {
    await saveNotes(db, req.user.id, req.body);
    res.json({ ok: true });
  });
  app.get('/api/cohort/skills-gap', async (req, res) => res.json(await cohortSkillsGap(db, req.user)));
}
