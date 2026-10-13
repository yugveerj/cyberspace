import { before,after,test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,mkdir,rm } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { startDevelopmentDatabase } from '../scripts/development-database.js';
import { availablePort } from '../scripts/local-postgres.js';
import { createPool,migrate } from '../src/db.js';
import { getConfig } from '../src/config.js';
import { createApp } from '../src/app.js';
import { seedDemo } from '../src/seed.js';

let dir,database,pool,app,accounts,maya,eli,mentor,other,activities,submission;
async function signIn(email) {
  const agent=request.agent(app),a=accounts.find(a => a.email===email);
  const response=await agent.post('/api/auth/login').send({email,password:a.password}).expect(200);
  return {agent,csrf:response.body.csrfToken,user:response.body.user};
}
const post=(actor,url) => actor.agent.post(`/api${url}`).set('X-CSRF-Token',actor.csrf);
const evidence='I analyzed the practice message and documented three warning signs with supporting examples.';
const create=async (title='Additional practice activity') => (await post(mentor,'/activities').send({title,instructions:'Complete the practice lab and explain the result.',defaultPoints:30}).expect(201)).body.id;
before(async () => {
  dir=await mkdtemp('/private/tmp/cyberspace-test-');
  await mkdir(path.join(dir,'uploads'),{mode:0o700});
  database=await startDevelopmentDatabase(dir,await availablePort(),process.env.TEST_DB_ENGINE || 'pglite');
  const config=getConfig({DATABASE_URL:database.databaseUrl,DATA_DIR:dir,NODE_ENV:'test',DEMO_MODE:'true',LOCAL_DB_ENGINE:database.engine});
  pool=await createPool(config); await migrate(pool); accounts=await seedDemo(pool,dir); app=createApp(pool,config);
  maya=await signIn('maya@example.test'); eli=await signIn('eli@example.test'); mentor=await signIn('casey@example.test'); other=await signIn('other@example.test');
  activities=(await maya.agent.get('/api/activities').expect(200)).body;
});
after(async () => {if(pool) await pool.end(); if(database) await database.database.stop(); if(dir) await rm(dir,{recursive:true,force:true});});

test('schema migration and demo seed are idempotent',async () => {
  await migrate(pool); await seedDemo(pool,dir);
  assert.equal((await pool.query('SELECT COUNT(*)::int AS count FROM activities')).rows[0].count,5);
  assert.equal((await pool.query('SELECT COUNT(*)::int AS count FROM schema_migrations')).rows[0].count,1);
});
test('authentication, role, CSRF, and origin checks reject unauthorized changes',async () => {
  await request(app).get('/api/activities').expect(401);
  await maya.agent.post('/api/activities').send({}).expect(403);
  await post(maya,'/activities').send({}).expect(403);
  await post(mentor,'/activities').set('Origin','https://different.example').send({}).expect(403);
  await request(app).post('/api/auth/login').send({email:'maya@example.test',password:'wrong'}).expect(401);
  await maya.agent.get('/api/cohort/report').expect(403);
  await maya.agent.get('/api/cohort/report.csv').expect(403);
  assert.equal(activities.length,4);
});
test('written evidence creates pending work without awarding points',async () => {
  submission=(await post(maya,'/submissions').field('activityId',activities[0].id).field('notes',evidence).expect(201)).body;
  assert.equal(submission.version,1); assert.equal(submission.status,'submitted');
  const p=(await maya.agent.get('/api/progress').expect(200)).body;
  assert.equal(p.totalPoints,0); assert.equal(p.pending,1);
  await post(maya,`/submissions/${submission.id}/review`).send({decision:'approved',feedback:'Nice',awardedPoints:50}).expect(403);
});
test('student and cohort boundaries protect evidence and activity administration',async () => {
  await eli.agent.get(`/api/submissions/${submission.id}`).expect(404);
  await other.agent.get(`/api/submissions/${submission.id}`).expect(404);
  await post(other,`/submissions/${submission.id}/review`).send({decision:'approved',feedback:'Approved',awardedPoints:50}).expect(404);
  await other.agent.patch(`/api/activities/${activities[0].id}`).set('X-CSRF-Token',other.csrf).send({title:'Changed title',instructions:'These are new instructions.',defaultPoints:20}).expect(404);
  assert.equal((await eli.agent.get('/api/submissions').expect(200)).body.length,1);
});
test('pending work cannot be resubmitted and simultaneous attempts create one version',async () => {
  await post(maya,'/submissions').field('activityId',activities[0].id).field('notes',evidence).expect(409);
  const id=await create('Simultaneous submission test');
  const results=await Promise.all([1,2].map(() => post(maya,'/submissions').field('activityId',id).field('notes',evidence)));
  assert.deepEqual(results.map(r => r.status).sort(),[201,409]);
  assert.equal((await pool.query('SELECT COUNT(*)::int AS count FROM submissions WHERE activity_id=$1',[id])).rows[0].count,1);
});
test('requesting a revision preserves history and awards no points',async () => {
  const body={decision:'needs_revision',feedback:'Please add a specific reporting step.'};
  await post(mentor,`/submissions/${submission.id}/review`).send(body).expect(200);
  assert.equal((await maya.agent.get('/api/progress')).body.needsRevision,1);
  assert.equal((await maya.agent.get('/api/progress')).body.totalPoints,0);
  const revised=(await post(maya,'/submissions').field('activityId',activities[0].id).field('notes',evidence+' I would report it to the practice help desk.').expect(201)).body;
  assert.equal(revised.version,2);
  const old=(await maya.agent.get(`/api/submissions/${submission.id}`).expect(200)).body;
  assert.equal(old.isLatest,false); assert.equal(old.review.feedback,body.feedback);
  submission=revised;
});
test('approval retry and simultaneous reviews award points exactly once',async () => {
  const body={decision:'approved',feedback:'Clear evidence and reporting plan.',awardedPoints:65};
  const results=await Promise.all([1,2].map(() => post(mentor,`/submissions/${submission.id}/review`).send(body)));
  assert.ok(results.every(r => r.status===200)); assert.deepEqual(results.map(r => r.body.replayed).sort(),[false,true]);
  const p=(await maya.agent.get('/api/progress')).body;
  assert.equal(p.totalPoints,65); assert.equal(p.approved,1);
  await post(mentor,`/submissions/${submission.id}/review`).send({...body,awardedPoints:66}).expect(409);
  await post(maya,'/submissions').field('activityId',activities[0].id).field('notes',evidence).expect(409);
  assert.equal((await pool.query('SELECT COUNT(*)::int AS count FROM activity_credits WHERE student_id=$1',[maya.user.id])).rows[0].count,1);
});
test('changing default points and archiving preserve awards and block new submissions',async () => {
  const a=activities[0];
  await mentor.agent.patch(`/api/activities/${a.id}`).set('X-CSRF-Token',mentor.csrf).send({title:a.title,instructions:a.instructions,defaultPoints:100,active:false}).expect(200);
  assert.equal((await maya.agent.get('/api/progress')).body.totalPoints,65);
  const id=await create('Archived before submission');
  await mentor.agent.patch(`/api/activities/${id}`).set('X-CSRF-Token',mentor.csrf).send({title:'Archived before submission',instructions:'Complete the practice lab and explain the result.',defaultPoints:30,active:false}).expect(200);
  await post(maya,'/submissions').field('activityId',id).field('notes',evidence).expect(409);
});
test('input validation rejects unsafe URLs, invalid scores, and unsupported uploads',async () => {
  await post(mentor,'/activities').send({title:'Invalid scoring example',instructions:'These are valid detailed instructions.',defaultPoints:true}).expect(400);
  await post(maya,'/submissions').field('activityId',activities[1].id).field('evidenceUrl','javascript:alert(1)').expect(400);
  await post(maya,'/submissions').field('activityId',activities[1].id).field('notes','too short').expect(400);
  await post(maya,'/submissions').field('activityId',activities[1].id).attach('file',Buffer.from('<script>alert(1)</script>'),{filename:'fake.png',contentType:'image/png'}).expect(415);
  await post(maya,'/submissions').field('activityId',activities[1].id).attach('file',Buffer.alloc(5*1024*1024+1,65),{filename:'too-big.txt',contentType:'text/plain'}).expect(413);
});
test('evidence files are private, downloadable, and outside public assets',async () => {
  const s=(await post(maya,'/submissions').field('activityId',activities[1].id).attach('file',Buffer.from(evidence),{filename:'practice-evidence.txt',contentType:'text/plain'}).expect(201)).body;
  const file=await maya.agent.get(s.file.url).expect(200);
  assert.equal(file.text,evidence); assert.match(file.headers['content-disposition'],/attachment/);
  await mentor.agent.get(s.file.url).expect(200);
  await eli.agent.get(s.file.url).expect(404); await other.agent.get(s.file.url).expect(404);
  await request(app).get(s.file.url).expect(401);
  await request(app).get('/uploads/practice-evidence.txt').expect(404);
  assert.equal(s.file.type,'text/plain');
});
test('leaderboard reveals aliases only and identified report is cohort scoped',async () => {
  const board=(await maya.agent.get('/api/leaderboard').expect(200)).body;
  assert.equal(board.length,2); assert.equal(board[0].alias,'Cipher Fox'); assert.equal(board[0].points,65);
  assert.ok(board.every(r => Object.keys(r).sort().join()===['rank','alias','points','completed','isYou'].sort().join()));
  const report=(await mentor.agent.get('/api/cohort/report').expect(200)).body;
  assert.equal(report.length,2); assert.equal(report.find(s => s.id===maya.user.id).totalPoints,65);
  const csv=await mentor.agent.get('/api/cohort/report.csv').expect(200);
  assert.match(csv.headers['content-type'],/text\/csv/); assert.match(csv.text,/Maya Chen/); assert.doesNotMatch(csv.text,/Other Cohort/);
  assert.deepEqual((await other.agent.get('/api/cohort/report').expect(200)).body,[]);
});
test('session logout invalidates access and production rejects demo accounts',async () => {
  const fresh=await signIn('maya@example.test');
  await post(fresh,'/auth/logout').expect(200); await fresh.agent.get('/api/auth/me').expect(401);
  assert.throws(() => getConfig({NODE_ENV:'production',DEMO_MODE:'true',DATABASE_URL:'postgresql://test'}),/disabled/);
  const config=getConfig({DATABASE_URL:database.databaseUrl,DATA_DIR:dir,NODE_ENV:'production',LOCAL_DB_ENGINE:database.engine});
  await request(createApp(pool,config)).get('/api/demo/accounts').expect(404);
});
test('database restart preserves awarded points and revision history',async () => {
  await pool.end();
  await database.database.stop();
  database=await startDevelopmentDatabase(dir,await availablePort());
  pool=await createPool(getConfig({DATABASE_URL:database.databaseUrl,DATA_DIR:dir,NODE_ENV:'test',LOCAL_DB_ENGINE:database.engine}));
  await migrate(pool);
  const credit=await pool.query('SELECT awarded_points FROM activity_credits WHERE student_id=$1',[maya.user.id]);
  assert.equal(credit.rows[0].awarded_points,65);
  const history=await pool.query('SELECT version,status FROM submissions WHERE activity_id=$1 AND student_id=$2 ORDER BY version',[activities[0].id,maya.user.id]);
  assert.deepEqual(history.rows,[{version:1,status:'needs_revision'},{version:2,status:'approved'}]);
});
