import { randomUUID } from 'node:crypto';
import { writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { transaction } from './db.js';
import { HttpError, requireRole, uuid, text, points, evidenceUrl } from './security.js';

const publicFile = row => row.file_key ? {
  name: row.file_name, type: row.file_type, size: row.file_size,
  url: `/api/submissions/${row.id}/file`,
} : null;

export function serializeSubmission(row) {
  return {
    id: row.id, activityId: row.activity_id, studentId: row.student_id,
    activityTitle: row.activity_title, studentName: row.student_name,
    defaultPoints: row.default_points, version: row.version, status: row.status,
    evidenceUrl: row.evidence_url, notes: row.notes, createdAt: row.created_at,
    isLatest: row.is_latest, file: publicFile(row),
    review: row.review_id ? {
      id: row.review_id, decision: row.decision, feedback: row.feedback,
      awardedPoints: row.awarded_points, reviewerName: row.reviewer_name, createdAt: row.reviewed_at,
    } : null,
  };
}

const submissionSelect = `SELECT s.*, a.title AS activity_title, a.default_points, u.name AS student_name,
  r.id AS review_id, r.decision, r.feedback, r.awarded_points, r.created_at AS reviewed_at,
  reviewer.name AS reviewer_name,
  NOT EXISTS (SELECT 1 FROM submissions newer WHERE newer.activity_id=s.activity_id AND newer.student_id=s.student_id AND newer.version>s.version) AS is_latest
  FROM submissions s JOIN activities a ON a.id=s.activity_id JOIN users u ON u.id=s.student_id
  LEFT JOIN reviews r ON r.submission_id=s.id LEFT JOIN users reviewer ON reviewer.id=r.reviewer_id`;

export async function listSubmissions(pool, user, id) {
  const args = [user.cohort_id];
  let where = ' WHERE a.cohort_id=$1';
  if (user.role === 'student') { args.push(user.id); where += ` AND s.student_id=$${args.length}`; }
  if (id) { args.push(uuid(id)); where += ` AND s.id=$${args.length}`; }
  const result = await pool.query(submissionSelect + where + ' ORDER BY s.created_at DESC, s.version DESC', args);
  if (id && !result.rowCount) throw new HttpError(404, 'Submission not found.');
  return id ? result.rows[0] : result.rows.map(serializeSubmission);
}

export async function listActivities(pool, user) {
  const { rows } = await pool.query(`SELECT a.*, s.id AS submission_id, s.status, s.version,
    s.created_at AS submitted_at, r.feedback, credit.awarded_points
    FROM activities a
    LEFT JOIN LATERAL (SELECT * FROM submissions WHERE activity_id=a.id AND student_id=$2 ORDER BY version DESC LIMIT 1) s ON true
    LEFT JOIN reviews r ON r.submission_id=s.id
    LEFT JOIN activity_credits credit ON credit.activity_id=a.id AND credit.student_id=$2
    WHERE a.cohort_id=$1 AND (a.active OR $3 OR s.id IS NOT NULL) ORDER BY a.created_at, a.title`,
  [user.cohort_id, user.id, user.role === 'instructor']);
  return rows.map(r => ({
    id: r.id, title: r.title, instructions: r.instructions, defaultPoints: r.default_points,
    active: r.active, createdAt: r.created_at,
    latestSubmission: r.submission_id ? { id: r.submission_id, status: r.status, version: r.version, createdAt: r.submitted_at, feedback: r.feedback } : null,
    awardedPoints: r.awarded_points ?? null,
  }));
}

export async function saveActivity(pool, user, body, id) {
  requireRole(user, 'instructor');
  const title = text(body.title, 'Activity title', 3, 120);
  const instructions = text(body.instructions, 'Instructions', 10, 5000);
  const defaultPoints = points(body.defaultPoints);
  if (body.active !== undefined && typeof body.active !== 'boolean') throw new HttpError(400, 'Active must be true or false.');
  if (id) {
    const result = await pool.query(`UPDATE activities SET title=$1,instructions=$2,default_points=$3,active=$4,updated_at=now()
      WHERE id=$5 AND cohort_id=$6 RETURNING id`, [title, instructions, defaultPoints, body.active ?? true, uuid(id), user.cohort_id]);
    if (!result.rowCount) throw new HttpError(404, 'Activity not found.');
    return result.rows[0];
  }
  const { rows } = await pool.query('INSERT INTO activities (cohort_id,created_by,title,instructions,default_points) VALUES ($1,$2,$3,$4,$5) RETURNING id',
    [user.cohort_id, user.id, title, instructions, defaultPoints]);
  return rows[0];
}

function validateFile(file) {
  if (!file) return null;
  const buf = file.buffer;
  let type;
  if (buf.subarray(0, 5).toString() === '%PDF-') type = 'application/pdf';
  else if (buf.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) type = 'image/png';
  else if (buf[0] === 255 && buf[1] === 216 && buf[2] === 255) type = 'image/jpeg';
  else if (file.originalname.toLowerCase().endsWith('.txt') && !buf.includes(0)) {
    try { new TextDecoder('utf-8', { fatal: true }).decode(buf); type = 'text/plain'; } catch { /* reject invalid UTF-8 */ }
  }
  if (!type) throw new HttpError(415, 'Upload a PDF, PNG, JPEG, or UTF-8 text file.');
  const name = path.basename(file.originalname.replaceAll('\\', '/')).replace(/[\x00-\x1f\x7f]/g, '').slice(0, 200) || 'evidence';
  if (!buf.length) throw new HttpError(400, 'Evidence files cannot be empty.');
  return { key: randomUUID(), name, type, size: buf.length, buffer: buf };
}

export async function submitEvidence(pool, user, body, file, uploadsDir) {
  requireRole(user, 'student');
  const activityId = uuid(body.activityId);
  const url = evidenceUrl(body.evidenceUrl);
  const notes = body.notes ? text(body.notes, 'Evidence notes', 1, 5000) : '';
  const upload = validateFile(file);
  if (!url && !upload && notes.length < 20) throw new HttpError(400, 'Add an evidence link, a file, or at least 20 characters of written evidence.');
  let savedFile, committed = false;
  try {
    const id = await transaction(pool, async client => {
      // Serialize simultaneous attempts for the same student/activity.
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`${user.id}:${activityId}`]);
      const activity = await client.query('SELECT * FROM activities WHERE id=$1 AND cohort_id=$2 FOR SHARE', [activityId, user.cohort_id]);
      if (!activity.rowCount) throw new HttpError(404, 'Activity not found.');
      if (!activity.rows[0].active) throw new HttpError(409, 'This activity is archived.');
      const latest = await client.query('SELECT version,status FROM submissions WHERE activity_id=$1 AND student_id=$2 ORDER BY version DESC LIMIT 1', [activityId, user.id]);
      if (latest.rowCount && latest.rows[0].status !== 'needs_revision') {
        throw new HttpError(409, latest.rows[0].status === 'approved' ? 'This activity is already approved.' : 'A submission is already awaiting review.');
      }
      if (upload) {
        savedFile = path.join(uploadsDir, upload.key);
        await writeFile(savedFile, upload.buffer, { mode: 0o600, flag: 'wx' });
      }
      const result = await client.query(`INSERT INTO submissions
        (activity_id,student_id,version,evidence_url,notes,file_key,file_name,file_type,file_size)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [activityId,user.id,(latest.rows[0]?.version ?? 0)+1,url,notes,upload?.key ?? null,upload?.name ?? null,upload?.type ?? null,upload?.size ?? null]);
      return result.rows[0].id;
    });
    committed = true;
    return serializeSubmission(await listSubmissions(pool, user, id));
  } catch (error) {
    if (savedFile && !committed) await rm(savedFile, { force: true });
    throw error;
  }
}

export async function reviewSubmission(pool, user, submissionId, body) {
  requireRole(user, 'instructor');
  uuid(submissionId);
  const decision = body.decision;
  if (!['approved', 'needs_revision'].includes(decision)) throw new HttpError(400, 'Choose approved or needs_revision.');
  const feedback = text(body.feedback, 'Feedback', 1, 5000);
  const awardedPoints = decision === 'approved' ? points(body.awardedPoints) : null;
  return transaction(pool, async client => {
    const initial = await client.query('SELECT student_id,activity_id FROM submissions WHERE id=$1', [submissionId]);
    if (!initial.rowCount) throw new HttpError(404, 'Submission not found.');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`${initial.rows[0].student_id}:${initial.rows[0].activity_id}`]);
    const result = await client.query(`SELECT s.*,a.cohort_id FROM submissions s JOIN activities a ON a.id=s.activity_id WHERE s.id=$1 FOR UPDATE OF s`, [submissionId]);
    const submission = result.rows[0];
    if (submission.cohort_id !== user.cohort_id) throw new HttpError(404, 'Submission not found.');
    const previous = await client.query('SELECT * FROM reviews WHERE submission_id=$1', [submissionId]);
    if (previous.rowCount) {
      const r = previous.rows[0];
      if (r.decision === decision && r.feedback === feedback && r.awarded_points === awardedPoints && r.reviewer_id === user.id) {
        return { id: r.id, decision, awardedPoints, replayed: true };
      }
      throw new HttpError(409, 'This version has already been reviewed. Review its new revision instead.');
    }
    const latest = await client.query('SELECT id FROM submissions WHERE student_id=$1 AND activity_id=$2 ORDER BY version DESC LIMIT 1', [submission.student_id, submission.activity_id]);
    if (latest.rows[0].id !== submissionId || submission.status !== 'submitted') throw new HttpError(409, 'Only the latest pending version can be reviewed.');
    const review = await client.query(`INSERT INTO reviews (submission_id,reviewer_id,decision,feedback,awarded_points) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [submissionId,user.id,decision,feedback,awardedPoints]);
    await client.query('UPDATE submissions SET status=$1 WHERE id=$2', [decision, submissionId]);
    if (decision === 'approved') {
      await client.query('INSERT INTO activity_credits (student_id,activity_id,review_id,awarded_points) VALUES ($1,$2,$3,$4)',
        [submission.student_id,submission.activity_id,review.rows[0].id,awardedPoints]);
    }
    return { id: review.rows[0].id, decision, awardedPoints, replayed: false };
  });
}

export async function progress(pool, user) {
  const activities = await listActivities(pool, user);
  const credits = await pool.query('SELECT COALESCE(SUM(awarded_points),0)::int AS points,COUNT(*)::int AS approved FROM activity_credits WHERE student_id=$1', [user.id]);
  const active = activities.filter(a => a.active);
  const approvedActive = active.filter(a => a.latestSubmission?.status === 'approved').length;
  return {
    totalPoints: credits.rows[0].points, approved: credits.rows[0].approved,
    activeActivities: active.length,
    pending: activities.filter(a => a.latestSubmission?.status === 'submitted').length,
    needsRevision: activities.filter(a => a.latestSubmission?.status === 'needs_revision').length,
    completionRate: active.length ? Math.round(approvedActive / active.length * 100) : 0,
    activities,
  };
}

export async function leaderboard(pool, user) {
  const { rows } = await pool.query(`SELECT u.id,u.leaderboard_alias AS alias,
    COALESCE(SUM(c.awarded_points),0)::int AS points,COUNT(c.activity_id)::int AS completed
    FROM users u LEFT JOIN activity_credits c ON c.student_id=u.id
    WHERE u.cohort_id=$1 AND u.role='student' AND u.active
    GROUP BY u.id ORDER BY points DESC,alias`, [user.cohort_id]);
  let previousPoints = null, rank = 0;
  return rows.map((r,i) => {
    if (r.points !== previousPoints) rank = i+1;
    previousPoints = r.points;
    return { rank, alias: r.alias, points: r.points, completed: r.completed, isYou: r.id === user.id };
  });
}

export async function cohortReport(pool, user) {
  requireRole(user, 'instructor');
  const students = await pool.query(`SELECT id,name,email,leaderboard_alias FROM users WHERE cohort_id=$1 AND role='student' AND active ORDER BY name`, [user.cohort_id]);
  return Promise.all(students.rows.map(async s => {
    const result = await progress(pool, { ...s, cohort_id:user.cohort_id, role:'student' });
    return { id:s.id, name:s.name, email:s.email, alias:s.leaderboard_alias, ...result };
  }));
}
