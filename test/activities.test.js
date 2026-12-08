import { before,after,test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,mkdir,rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import request from 'supertest';
import { openDb,migrate } from '../server/db.js';
import { getConfig } from '../server/config.js';
import { createApp } from '../server/app.js';
import { seedDemo } from '../server/seed.js';

let dir,db,app,accounts,maya,eli,mentor,other,activities,submission;
async function signIn(email) {
  const agent=request.agent(app),a=accounts.find(a => a.email===email);
  const response=await agent.post('/api/auth/login').send({email,password:a.password}).expect(200);
  return {agent,csrf:response.body.csrfToken,user:response.body.user};
}
const post=(actor,url) => actor.agent.post(`/api${url}`).set('X-CSRF-Token',actor.csrf);
const evidence='I analyzed the practice message and documented three warning signs with supporting examples.';
const create=async (title='Additional practice activity') => (await post(mentor,'/activities').send({title,instructions:'Complete the practice lab and explain the result.',defaultPoints:5}).expect(201)).body.id;
before(async () => {
  dir=await mkdtemp(path.join(tmpdir(),'cyberspace-test-'));
  await mkdir(path.join(dir,'uploads'),{mode:0o700});
  const config=getConfig({DATA_DIR:dir,NODE_ENV:'test',DEMO_MODE:'true'});
  db=openDb(config); await migrate(db); accounts=await seedDemo(db,dir); app=createApp(db,config);
  maya=await signIn('maya@example.test'); eli=await signIn('eli@example.test'); mentor=await signIn('casey@example.test'); other=await signIn('other@example.test');
  activities=(await maya.agent.get('/api/activities').expect(200)).body;
});
after(async () => {if(db) await db.end(); if(dir) await rm(dir,{recursive:true,force:true});});

test('schema migration and demo seed are idempotent',async () => {
  await migrate(db); await seedDemo(db,dir);
  assert.equal((await db.query('SELECT COUNT(*) AS count FROM activities')).rows[0].count,7);
  assert.equal((await db.query('SELECT COUNT(*) AS count FROM schema_migrations')).rows[0].count,4);
});
test('authentication, role, CSRF, and origin checks reject unauthorized changes',async () => {
  await request(app).get('/api/activities').expect(401);
  await maya.agent.post('/api/activities').send({}).expect(403);
  await post(maya,'/activities').send({}).expect(403);
  await post(mentor,'/activities').set('Origin','https://different.example').send({}).expect(403);
  await request(app).post('/api/auth/login').send({email:'maya@example.test',password:'wrong'}).expect(401);
  await maya.agent.get('/api/cohort/report').expect(403);
  await maya.agent.get('/api/cohort/report.csv').expect(403);
  assert.equal(activities.length,6);
});
test('written evidence creates pending work without awarding points',async () => {
  submission=(await post(maya,'/submissions').field('activityId',activities[0].id).field('notes',evidence).expect(201)).body;
  assert.equal(submission.version,1); assert.equal(submission.status,'submitted');
  const p=(await maya.agent.get('/api/progress').expect(200)).body;
  assert.equal(p.totalPoints,0); assert.equal(p.pending,1);
  await post(maya,`/submissions/${submission.id}/review`).send({decision:'approved',feedback:'Nice',awardedPoints:8}).expect(403);
});
test('student and cohort boundaries protect evidence and activity administration',async () => {
  await eli.agent.get(`/api/submissions/${submission.id}`).expect(404);
  await other.agent.get(`/api/submissions/${submission.id}`).expect(404);
  await post(other,`/submissions/${submission.id}/review`).send({decision:'approved',feedback:'Approved',awardedPoints:8}).expect(404);
  await other.agent.patch(`/api/activities/${activities[0].id}`).set('X-CSRF-Token',other.csrf).send({title:'Changed title',instructions:'These are new instructions.',defaultPoints:6}).expect(404);
  assert.equal((await eli.agent.get('/api/submissions').expect(200)).body.length,1);
});
test('pending work cannot be resubmitted and simultaneous attempts create one version',async () => {
  await post(maya,'/submissions').field('activityId',activities[0].id).field('notes',evidence).expect(409);
  const id=await create('Simultaneous submission test');
  const results=await Promise.all([1,2].map(() => post(maya,'/submissions').field('activityId',id).field('notes',evidence)));
  assert.deepEqual(results.map(r => r.status).sort(),[201,409]);
  assert.equal((await db.query('SELECT COUNT(*) AS count FROM submissions WHERE activity_id=$1',[id])).rows[0].count,1);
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
  const body={decision:'approved',feedback:'Clear evidence and reporting plan.',awardedPoints:9};
  const results=await Promise.all([1,2].map(() => post(mentor,`/submissions/${submission.id}/review`).send(body)));
  assert.ok(results.every(r => r.status===200)); assert.deepEqual(results.map(r => r.body.replayed).sort(),[false,true]);
  const p=(await maya.agent.get('/api/progress')).body;
  assert.equal(p.totalPoints,9); assert.equal(p.approved,1);
  await post(mentor,`/submissions/${submission.id}/review`).send({...body,awardedPoints:10}).expect(409);
  await post(maya,'/submissions').field('activityId',activities[0].id).field('notes',evidence).expect(409);
  assert.equal((await db.query('SELECT COUNT(*) AS count FROM activity_credits WHERE student_id=$1',[maya.user.id])).rows[0].count,1);
});
test('changing default points and archiving preserve awards and block new submissions',async () => {
  const a=activities[0];
  await mentor.agent.patch(`/api/activities/${a.id}`).set('X-CSRF-Token',mentor.csrf).send({title:a.title,instructions:a.instructions,defaultPoints:7,active:false}).expect(200);
  assert.equal((await maya.agent.get('/api/progress')).body.totalPoints,9);
  const id=await create('Archived before submission');
  await mentor.agent.patch(`/api/activities/${id}`).set('X-CSRF-Token',mentor.csrf).send({title:'Archived before submission',instructions:'Complete the practice lab and explain the result.',defaultPoints:5,active:false}).expect(200);
  await post(maya,'/submissions').field('activityId',id).field('notes',evidence).expect(409);
});
test('input validation rejects unsafe URLs, invalid scores, and unsupported uploads',async () => {
  await post(mentor,'/activities').send({title:'Invalid scoring example',instructions:'These are valid detailed instructions.',defaultPoints:true}).expect(400);
  await post(maya,'/submissions').field('activityId',activities[1].id).field('evidenceUrl','javascript:alert(1)').expect(400);
  await post(maya,'/submissions').field('activityId',activities[1].id).field('notes','too short').expect(400);
  await post(maya,'/submissions').field('activityId',activities[1].id).attach('file',Buffer.from('<script>alert(1)</script>'),{filename:'fake.png',contentType:'image/png'}).expect(415);
  await post(maya,'/submissions').field('activityId',activities[1].id).attach('file',Buffer.alloc(5*1024*1024+1,9),{filename:'too-big.txt',contentType:'text/plain'}).expect(413);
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
  assert.equal(board.length,2); assert.equal(board[0].alias,'Cipher Fox'); assert.equal(board[0].points,9);
  assert.ok(board.every(r => Object.keys(r).sort().join()===['rank','alias','points','completed','isYou'].sort().join()));
  const report=(await mentor.agent.get('/api/cohort/report').expect(200)).body;
  assert.equal(report.length,2); assert.equal(report.find(s => s.id===maya.user.id).totalPoints,9);
  const csv=await mentor.agent.get('/api/cohort/report.csv').expect(200);
  assert.match(csv.headers['content-type'],/text\/csv/); assert.match(csv.text,/Maya Chen/); assert.doesNotMatch(csv.text,/Other Cohort/);
  assert.deepEqual((await other.agent.get('/api/cohort/report').expect(200)).body,[]);
});
test('session logout invalidates access and production rejects demo accounts',async () => {
  const fresh=await signIn('maya@example.test');
  await post(fresh,'/auth/logout').expect(200); await fresh.agent.get('/api/auth/me').expect(401);
  assert.throws(() => getConfig({NODE_ENV:'production',DEMO_MODE:'true'}),/disabled/);
  const config=getConfig({DATA_DIR:dir,NODE_ENV:'production'});
  await request(createApp(db,config)).get('/api/demo/accounts').expect(404);
});
test('proxy trust is off by default and set only from TRUST_PROXY',() => {
  assert.equal(getConfig({DATA_DIR:dir,NODE_ENV:'test'}).trustProxy,0);
  assert.equal(createApp(db,getConfig({DATA_DIR:dir,NODE_ENV:'test'})).get('trust proxy'),false);
  assert.equal(createApp(db,getConfig({DATA_DIR:dir,NODE_ENV:'test',TRUST_PROXY:'1'})).get('trust proxy'),1);
  assert.throws(() => getConfig({TRUST_PROXY:'true'}),/TRUST_PROXY/);
  assert.throws(() => getConfig({TRUST_PROXY:'9'}),/TRUST_PROXY/);
});
test('database restart preserves awarded points and revision history',async () => {
  await db.end();
  db=openDb(getConfig({DATA_DIR:dir,NODE_ENV:'test'}));
  await migrate(db);
  const credit=await db.query('SELECT awarded_points FROM activity_credits WHERE student_id=$1',[maya.user.id]);
  assert.equal(credit.rows[0].awarded_points,9);
  const history=await db.query('SELECT version,status FROM submissions WHERE activity_id=$1 AND student_id=$2 ORDER BY version',[activities[0].id,maya.user.id]);
  assert.deepEqual(history.rows,[{version:1,status:'needs_revision'},{version:2,status:'approved'}]);
});
