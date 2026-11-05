// Feature 3: Portfolio Builder.
// Entries, a roadmap checklist, and certification milestones. Limits match the proposal (Table 4).
import { transaction } from '../db.js';
import { HttpError, requireRole, uuid } from '../security.js';

export const CATEGORIES = ['project', 'certification', 'internship', 'hackathon', 'other'];

function plainText(value, label, max, required = false) {
  if (value === undefined || value === null || value === '') {
    if (required) throw new HttpError(400, `${label} is required.`);
    return '';
  }
  if (typeof value !== 'string') throw new HttpError(400, `${label} must be text.`);
  const result = value.trim();
  if (required && !result) throw new HttpError(400, `${label} is required.`);
  if (result.length > max) throw new HttpError(400, `${label} must be ${max} characters or fewer.`);
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(result)) throw new HttpError(400, `${label} has characters that aren't allowed.`);
  return result;
}

function dateValue(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new HttpError(400, 'Date must be YYYY-MM-DD.');
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) throw new HttpError(400, 'Choose a real calendar date.');
  return value;
}

function linkValue(value) {
  const result = plainText(value, 'Supporting link', 2048);
  if (!result) return null;
  let url;
  try { url = new URL(result); } catch { throw new HttpError(400, 'Supporting link must be a full http:// or https:// URL.'); }
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password || /[\s\\]/u.test(result)) {
    throw new HttpError(400, 'Supporting link must be a full http:// or https:// URL without login details.');
  }
  return url.href;
}

export function validateEntry(body) {
  const title = plainText(body?.title, 'Title', 100, true);
  if (!CATEGORIES.includes(body?.category)) throw new HttpError(400, 'Choose a valid category.');
  const description = plainText(body?.description, 'Description', 500, true);
  if (!Array.isArray(body?.skills) || !body.skills.length || body.skills.length > 10) throw new HttpError(400, 'Add between 1 and 10 skills.');
  const seen = new Set(), skills = [];
  for (const raw of body.skills) {
    const skill = plainText(raw, 'Each skill', 40, true);
    if (!seen.has(skill.toLowerCase())) { seen.add(skill.toLowerCase()); skills.push(skill); }
  }
  return { title, category: body.category, date: dateValue(body?.date), description, skills, link: linkValue(body?.link) };
}

async function entriesFor(db, studentId) {
  const entries = (await db.query(`SELECT id, title, category, entry_date AS date, description, link, created_at, updated_at
    FROM portfolio_entries WHERE student_id=$1 ORDER BY entry_date DESC, created_at DESC`, [studentId])).rows;
  const skills = (await db.query(`SELECT ps.entry_id, ps.skill FROM portfolio_entry_skills ps
    JOIN portfolio_entries e ON e.id = ps.entry_id WHERE e.student_id=$1 ORDER BY ps.rowid`, [studentId])).rows;
  return entries.map(e => ({ ...e, skills: skills.filter(s => s.entry_id === e.id).map(s => s.skill) }));
}

export async function getPortfolio(db, student) {
  const profileRow = (await db.query('SELECT headline, bio FROM portfolio_profiles WHERE student_id=$1', [student.id])).rows[0];
  const done = new Set((await db.query('SELECT timeline_item_id FROM student_timeline WHERE student_id=$1', [student.id])).rows.map(r => r.timeline_item_id));
  const roadmap = (await db.query(`SELECT id, kind, category, title, description, start_date, end_date, date_label
    FROM timeline_items WHERE kind IN ('roadmap', 'checklist', 'deliverable') ORDER BY start_date, id`)).rows
    .map(item => ({ ...item, done: done.has(item.id) }));
  const certifications = (await db.query(`SELECT c.id, c.name, c.provider, c.target_date, sc.status, sc.updated_at
    FROM certifications c LEFT JOIN student_certifications sc ON sc.certification_id=c.id AND sc.student_id=$1 ORDER BY c.id`, [student.id])).rows;
  return {
    profile: { name: student.name, headline: profileRow?.headline ?? '', bio: profileRow?.bio ?? '' },
    entries: await entriesFor(db, student.id),
    roadmap,
    certifications,
  };
}

async function saveSkills(client, entryId, skills) {
  await client.query('DELETE FROM portfolio_entry_skills WHERE entry_id=$1', [entryId]);
  for (const skill of skills) await client.query('INSERT INTO portfolio_entry_skills (entry_id, skill) VALUES ($1, $2)', [entryId, skill]);
}

export async function createEntry(db, studentId, body) {
  const e = validateEntry(body);
  return transaction(db, async client => {
    const { rows } = await client.query(`INSERT INTO portfolio_entries (student_id, title, category, entry_date, description, link)
      VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`, [studentId, e.title, e.category, e.date, e.description, e.link]);
    await saveSkills(client, rows[0].id, e.skills);
    return rows[0].id;
  });
}

export async function updateEntry(db, studentId, id, body) {
  uuid(id);
  const e = validateEntry(body);
  await transaction(db, async client => {
    const result = await client.query(`UPDATE portfolio_entries SET title=$1, category=$2, entry_date=$3, description=$4, link=$5,
      updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=$6 AND student_id=$7`,
    [e.title, e.category, e.date, e.description, e.link, id, studentId]);
    if (!result.rowCount) throw new HttpError(404, 'Portfolio entry not found.');
    await saveSkills(client, id, e.skills);
  });
}

export async function deleteEntry(db, studentId, id) {
  uuid(id);
  const result = await db.query('DELETE FROM portfolio_entries WHERE id=$1 AND student_id=$2', [id, studentId]);
  if (!result.rowCount) throw new HttpError(404, 'Portfolio entry not found.');
}

export async function saveProfile(db, studentId, body) {
  const headline = plainText(body?.headline, 'Headline', 120);
  const bio = plainText(body?.bio, 'Bio', 500);
  await db.query(`INSERT INTO portfolio_profiles (student_id, headline, bio) VALUES ($1, $2, $3)
    ON CONFLICT (student_id) DO UPDATE SET headline=excluded.headline, bio=excluded.bio`, [studentId, headline, bio]);
}

export async function setRoadmapItem(db, studentId, itemId, done) {
  const id = Number(itemId);
  if (!Number.isInteger(id) || id < 1) throw new HttpError(400, 'A valid roadmap item id is required.');
  if (typeof done !== 'boolean') throw new HttpError(400, 'done must be true or false.');
  if (!(await db.query('SELECT 1 FROM timeline_items WHERE id=$1', [id])).rowCount) throw new HttpError(404, 'Roadmap item not found.');
  if (done) await db.query('INSERT INTO student_timeline (student_id, timeline_item_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [studentId, id]);
  else await db.query('DELETE FROM student_timeline WHERE student_id=$1 AND timeline_item_id=$2', [studentId, id]);
}

export async function setCertification(db, studentId, certId, status) {
  const id = Number(certId);
  if (!Number.isInteger(id) || id < 1) throw new HttpError(400, 'A valid certification id is required.');
  if (status !== null && !['planned', 'completed'].includes(status)) throw new HttpError(400, 'Status must be planned, completed, or null.');
  if (!(await db.query('SELECT 1 FROM certifications WHERE id=$1', [id])).rowCount) throw new HttpError(404, 'Certification not found.');
  if (status === null) await db.query('DELETE FROM student_certifications WHERE student_id=$1 AND certification_id=$2', [studentId, id]);
  else await db.query(`INSERT INTO student_certifications (student_id, certification_id, status) VALUES ($1, $2, $3)
    ON CONFLICT (student_id, certification_id) DO UPDATE SET status=excluded.status, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')`, [studentId, id, status]);
}

// Instructor view: read-only portfolios for their own cohort.
export async function cohortPortfolios(db, user) {
  requireRole(user, 'instructor');
  const students = (await db.query(`SELECT id, name FROM users WHERE cohort_id=$1 AND role='student' AND active ORDER BY name`, [user.cohort_id])).rows;
  return Promise.all(students.map(async s => {
    const p = await getPortfolio(db, s);
    return {
      id: s.id, name: s.name, profile: p.profile, entries: p.entries,
      roadmapDone: p.roadmap.filter(i => i.done).length, roadmapTotal: p.roadmap.length,
      certificationsDone: p.certifications.filter(c => c.status === 'completed').length,
    };
  }));
}

export function registerPortfolioRoutes(app, db) {
  const student = (req, _res, next) => { requireRole(req.user, 'student'); next(); };
  app.get('/api/me/portfolio', student, async (req, res) => res.json(await getPortfolio(db, req.user)));
  app.post('/api/me/portfolio/entries', student, async (req, res) => {
    const id = await createEntry(db, req.user.id, req.body);
    res.status(201).json({ id });
  });
  app.put('/api/me/portfolio/entries/:id', student, async (req, res) => {
    await updateEntry(db, req.user.id, req.params.id, req.body);
    res.json({ ok: true });
  });
  app.delete('/api/me/portfolio/entries/:id', student, async (req, res) => {
    await deleteEntry(db, req.user.id, req.params.id);
    res.json({ ok: true });
  });
  app.put('/api/me/portfolio/profile', student, async (req, res) => {
    await saveProfile(db, req.user.id, req.body);
    res.json({ ok: true });
  });
  app.put('/api/me/roadmap/:id', student, async (req, res) => {
    await setRoadmapItem(db, req.user.id, req.params.id, req.body?.done);
    res.json({ ok: true });
  });
  app.put('/api/me/certifications/:id', student, async (req, res) => {
    await setCertification(db, req.user.id, req.params.id, req.body?.status ?? null);
    res.json({ ok: true });
  });
  app.get('/api/cohort/portfolios', async (req, res) => res.json(await cohortPortfolios(db, req.user)));
}
