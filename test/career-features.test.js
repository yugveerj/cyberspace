// Tests for Feature 3 (Portfolio Builder), Feature 4 (Skills Gap Tracker), and opportunity marks.
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import request from 'supertest';
import { openDb, migrate } from '../server/db.js';
import { getConfig } from '../server/config.js';
import { createApp } from '../server/app.js';
import { seedDemo } from '../server/seed.js';
import { seedCareerData } from '../db/seed/seed.js';
import { seedDemoOpportunities } from '../server/features/opportunities.js';

let dir, db, app, accounts, maya, eli, casey, other;
async function signIn(email) {
  const agent = request.agent(app), account = accounts.find(a => a.email === email);
  const res = await agent.post('/api/auth/login').send({ email, password: account.password }).expect(200);
  return { agent, csrf: res.body.csrfToken, user: res.body.user };
}
const send = (who, method, url) => who.agent[method](`/api${url}`).set('X-CSRF-Token', who.csrf);
const entry = (over = {}) => ({
  title: 'Home lab network monitor', category: 'project', date: '2026-10-15',
  description: 'Built a small lab and looked at packet captures.', skills: ['Alert triage', 'Wireshark'],
  link: 'https://github.com/example/lab', ...over,
});

before(async () => {
  dir = await mkdtemp(path.join(tmpdir(),'cyberspace-career-test-'));
  await mkdir(path.join(dir, 'uploads'), { mode: 0o700 });
  const config = getConfig({ DATA_DIR: dir, NODE_ENV: 'test', DEMO_MODE: 'true' });
  db = openDb(config);
  await migrate(db); await seedCareerData(db);
  accounts = await seedDemo(db, dir); await seedDemoOpportunities(db);
  app = createApp(db, config);
  maya = await signIn('maya@example.test'); eli = await signIn('eli@example.test');
  casey = await signIn('casey@example.test'); other = await signIn('other@example.test');
});
after(async () => { await db?.end(); if (dir) await rm(dir, { recursive: true, force: true }); });

test('career data seeds 5 careers with 5-15 skills each and reseeding adds nothing', async () => {
  await seedCareerData(db);
  const careers = (await maya.agent.get('/api/careers').expect(200)).body;
  assert.equal(careers.length, 5);
  assert.ok(careers.every(c => c.skills.length >= 5 && c.skills.length <= 15));
  assert.equal((await db.query('SELECT COUNT(*) AS n FROM role_skills')).rows[0].n, 61);
});

test('skills gap: pick up to 3 careers, check skills, see percent', async () => {
  await send(maya, 'put', '/me/careers').send({ roleIds: [1, 2, 3, 4] }).expect(400);
  await send(maya, 'put', '/me/careers').send({ roleIds: [99] }).expect(404);
  let gap = (await send(maya, 'put', '/me/careers').send({ roleIds: [1, 2] }).expect(200)).body;
  assert.deepEqual(gap.selected, [1, 2]);
  const soc = (await maya.agent.get('/api/careers')).body.find(c => c.id === 1);
  for (const s of soc.skills.slice(0, 7)) gap = (await send(maya, 'put', `/me/skills/${s.id}`).send({ has: true }).expect(200)).body;
  const socProgress = gap.progress.find(p => p.id === 1);
  assert.equal(socProgress.have, 7); assert.equal(socProgress.percent, 50);
  assert.equal(socProgress.nextSkills.length, 5);
  gap = (await send(maya, 'put', `/me/skills/${soc.skills[0].id}`).send({ has: false }).expect(200)).body;
  assert.equal(gap.progress.find(p => p.id === 1).have, 6);
  await send(maya, 'put', '/me/skills/1').send({ has: 'yes' }).expect(400);
});

test('skills gap: notes save, instructors see their cohort only, students cannot see others', async () => {
  await send(maya, 'put', '/me/gap-notes').send({ strengths: 'Log reading', gaps: 'Cloud', evidence: '', priorities: 'Security+' }).expect(200);
  assert.equal((await maya.agent.get('/api/me/skills-gap')).body.notes.priorities, 'Security+');
  await send(maya, 'put', '/me/gap-notes').send({ strengths: 'x'.repeat(1001) }).expect(400);
  const cohort = (await casey.agent.get('/api/cohort/skills-gap').expect(200)).body;
  assert.equal(cohort.find(s => s.name === 'Maya Chen').careers.length, 2);
  assert.deepEqual((await other.agent.get('/api/cohort/skills-gap').expect(200)).body, []);
  await maya.agent.get('/api/cohort/skills-gap').expect(403);
  await casey.agent.get('/api/me/skills-gap').expect(403);
  assert.deepEqual((await eli.agent.get('/api/me/skills-gap')).body.selected, []);
});

test('portfolio: entry limits from the proposal are enforced', async () => {
  await send(maya, 'post', '/me/portfolio/entries').send(entry({ category: 'party' })).expect(400);
  await send(maya, 'post', '/me/portfolio/entries').send(entry({ description: 'x'.repeat(501) })).expect(400);
  await send(maya, 'post', '/me/portfolio/entries').send(entry({ skills: [] })).expect(400);
  await send(maya, 'post', '/me/portfolio/entries').send(entry({ skills: Array.from({ length: 11 }, (_, i) => `Skill ${i}`) })).expect(400);
  await send(maya, 'post', '/me/portfolio/entries').send(entry({ link: 'javascript:alert(1)' })).expect(400);
  await send(maya, 'post', '/me/portfolio/entries').send(entry({ link: 'https://user:pass@example.com' })).expect(400);
  await send(maya, 'post', '/me/portfolio/entries').send(entry({ date: '2026-02-30' })).expect(400);
  await send(maya, 'post', '/me/portfolio/entries').send(entry({ link: '' })).expect(201);
});

test('portfolio: create, edit, delete, and only the owner can change an entry', async () => {
  const { id } = (await send(maya, 'post', '/me/portfolio/entries').send(entry({ skills: ['Alert triage', 'alert triage', 'MITRE ATT&CK'] })).expect(201)).body;
  let p = (await maya.agent.get('/api/me/portfolio').expect(200)).body;
  const saved = p.entries.find(e => e.id === id);
  assert.deepEqual(saved.skills, ['Alert triage', 'MITRE ATT&CK']);
  await send(eli, 'put', `/me/portfolio/entries/${id}`).send(entry()).expect(404);
  await send(eli, 'delete', `/me/portfolio/entries/${id}`).expect(404);
  await send(maya, 'put', `/me/portfolio/entries/${id}`).send(entry({ title: 'Updated lab' })).expect(200);
  p = (await maya.agent.get('/api/me/portfolio')).body;
  assert.equal(p.entries.find(e => e.id === id).title, 'Updated lab');
  await send(maya, 'delete', `/me/portfolio/entries/${id}`).expect(200);
  p = (await maya.agent.get('/api/me/portfolio')).body;
  assert.ok(!p.entries.some(e => e.id === id));
  assert.equal((await eli.agent.get('/api/me/portfolio')).body.entries.length, 0);
});

test('portfolio skills that match a known skill count as evidence in the skills gap', async () => {
  const gap = (await maya.agent.get('/api/me/skills-gap')).body;
  assert.ok(gap.evidence.includes(8)); // 8 = Alert triage
});

test('portfolio: profile, roadmap, and certifications save per student', async () => {
  await send(maya, 'put', '/me/portfolio/profile').send({ headline: 'SOC student', bio: 'Learning detection.' }).expect(200);
  const before = (await maya.agent.get('/api/me/portfolio')).body;
  assert.equal(before.certifications.length, 5);
  assert.ok(before.roadmap.length > 0);
  const item = before.roadmap[0].id;
  await send(maya, 'put', `/me/roadmap/${item}`).send({ done: true }).expect(200);
  await send(maya, 'put', '/me/certifications/1').send({ status: 'completed' }).expect(200);
  await send(maya, 'put', '/me/certifications/2').send({ status: 'bogus' }).expect(400);
  const now = (await maya.agent.get('/api/me/portfolio')).body;
  assert.equal(now.profile.headline, 'SOC student');
  assert.equal(now.roadmap.find(i => i.id === item).done, true);
  assert.equal(now.certifications.find(c => c.id === 1).status, 'completed');
  assert.equal((await eli.agent.get('/api/me/portfolio')).body.roadmap.find(i => i.id === item).done, false);
});

test('portfolio: instructors get a read-only cohort view', async () => {
  const list = (await casey.agent.get('/api/cohort/portfolios').expect(200)).body;
  const m = list.find(s => s.name === 'Maya Chen');
  assert.ok(m.entries.length >= 1); assert.equal(m.certificationsDone, 1); assert.equal(m.roadmapDone, 1);
  assert.deepEqual((await other.agent.get('/api/cohort/portfolios').expect(200)).body, []);
  await maya.agent.get('/api/cohort/portfolios').expect(403);
  await send(casey, 'post', '/me/portfolio/entries').send(entry()).expect(403);
});

test('opportunity marks are per student and never award points', async () => {
  const feed = (await maya.agent.get('/api/events').expect(200)).body;
  const id = feed.events[0].id;
  const pointsBefore = (await maya.agent.get('/api/progress')).body.totalPoints;
  await send(maya, 'put', `/events/${id}/mark`).send({ status: 'completed' }).expect(200);
  await send(maya, 'put', `/events/${id}/mark`).send({ status: 'done' }).expect(400);
  await send(casey, 'put', `/events/${id}/mark`).send({ status: 'completed' }).expect(403);
  await send(other, 'put', `/events/${id}/mark`).send({ status: 'completed' }).expect(403);
  assert.equal((await maya.agent.get('/api/events')).body.events[0].myStatus, 'completed');
  assert.equal((await eli.agent.get('/api/events')).body.events[0].myStatus, null);
  assert.equal((await maya.agent.get('/api/progress')).body.totalPoints, pointsBefore);
  await send(maya, 'put', `/events/${id}/mark`).send({ status: null }).expect(200);
  assert.equal((await maya.agent.get('/api/events')).body.events[0].myStatus, null);
});

test('activity points must be 2 to 10', async () => {
  const base = { title: 'Point range check', instructions: 'Complete the practice lab and explain it.' };
  await send(casey, 'post', '/activities').send({ ...base, defaultPoints: 1 }).expect(400);
  await send(casey, 'post', '/activities').send({ ...base, defaultPoints: 11 }).expect(400);
  await send(casey, 'post', '/activities').send({ ...base, defaultPoints: 2 }).expect(201);
  await send(casey, 'post', '/activities').send({ ...base, defaultPoints: 10 }).expect(201);
});
