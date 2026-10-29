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
import { parseEventCsv,sampleEventCsv } from '../src/event-import.js';
import { seedDemoOpportunities } from '../src/opportunities.js';

let dir,database,pool,app,mentor,student,other,accounts,preview;
const headers='title,start_date,start_time,time_zone,source_url,why_useful';
const row=(title,date='2030-11-02',time='9:00 AM',url='https://example.org/event') => `${title},${date},${time},America/Phoenix,${url},Practice explaining a technical project`;
const csv=(...rows)=>Buffer.from([headers,...rows].join('\n'));
const post=(actor,url)=>actor.agent.post(`/api${url}`).set('X-CSRF-Token',actor.csrf);
const upload=(actor,data,name='events.csv')=>post(actor,'/events/import/preview').attach('file',data,{filename:name,contentType:'text/csv'});
async function login(email) {
  const agent=request.agent(app), account=accounts.find(a=>a.email===email);
  const result=await agent.post('/api/auth/login').send({email,password:account.password}).expect(200);
  return {agent,csrf:result.body.csrfToken};
}
before(async()=>{
  dir=await mkdtemp('/private/tmp/cyberspace-events-test-');await mkdir(path.join(dir,'uploads'),{mode:0o700});
  database=await startDevelopmentDatabase(dir,await availablePort(),process.env.TEST_DB_ENGINE || 'pglite');
  const config=getConfig({DATABASE_URL:database.databaseUrl,DATA_DIR:dir,NODE_ENV:'test',DEMO_MODE:'true',LOCAL_DB_ENGINE:database.engine});
  pool=await createPool(config);await migrate(pool);accounts=await seedDemo(pool,dir);app=createApp(pool,config);
  mentor=await login('casey@example.test');student=await login('maya@example.test');other=await login('other@example.test');
});
after(async()=>{if(pool)await pool.end();if(database)await database.database.stop();if(dir)await rm(dir,{recursive:true,force:true});});

test('CSV parser handles quoted commas, BOM, aliases, and unknown times',()=>{
  const data=Buffer.from('\ufeffEvent Name,Date,Time,Website,Why Useful\r\n"Workshop, practice",2030-11-02,TBD,https://example.org/workshop,"Learn, practice, and explain"\r\n');
  const result=parseEventCsv(data,'2030-10-01');
  assert.equal(result.rows[0].event.title,'Workshop, practice');assert.equal(result.rows[0].event.startTime,null);
  assert.deepEqual(result.rows[0].errors,[]);assert.match(result.rows[0].warnings.join(' '),/unknown/);
  assert.equal(parseEventCsv(Buffer.from(sampleEventCsv('2030-11-01'))).rows.length,3);
});
test('CSV validation catches dates, unsafe URLs, ambiguous times, and duplicate columns',()=>{
  const result=parseEventCsv(csv(row('Impossible date','2030-02-30'),row('Unsafe link','2030-11-02','9 AM','javascript:alert(1)'),row('Time range','2030-11-02','9-10 AM')));
  assert.ok(result.rows.every(r=>r.errors.length>0));
  assert.throws(()=>parseEventCsv(Buffer.from('title,event_name,start_date,source_url,why_useful\nOne,Two,2030-11-02,https://example.org,Learn')),/Two columns/);
  assert.throws(()=>parseEventCsv(Buffer.from('title,date\nA,2030-11-02')),/Missing column/);
  const zones=parseEventCsv(Buffer.from('title,start_date,time_zone,source_url,why_useful\nWorkshop,2030-11-02,America/New_York,https://example.org,Learn more'));
  assert.match(zones.rows[0].errors.join(' '),/Arizona/);
  assert.equal(parseEventCsv(csv(row('Repeated event'),row('Repeated event'))).rows[1].duplicateInFile,true);
});
test('event routes enforce login, role, CSRF, extension, and upload size',async()=>{
  await request(app).get('/api/events').expect(401);await student.agent.get('/api/events/imports').expect(403);
  await student.agent.get('/api/events/sample.csv').expect(403);await upload(student,csv(row('Student cannot import'))).expect(403);
  await mentor.agent.post('/api/events/import/preview').attach('file',csv(row('Missing token')),'events.csv').expect(403);
  await upload(mentor,csv(row('Wrong extension')),'events.txt').expect(400);
  await upload(mentor,Buffer.alloc(1024*1024+1,65)).expect(413);
  const sample=await mentor.agent.get('/api/events/sample.csv').expect(200);
  assert.match(sample.headers['content-disposition'],/attachment/);assert.equal(parseEventCsv(Buffer.from(sample.text)).rows.length,3);
});
test('private previews validate rows without publishing and can be reopened',async()=>{
  preview=(await upload(mentor,csv(row('New valid workshop'),row('Unknown time','2030-11-03',''),row('Bad date','2030-02-30'))).expect(201)).body;
  assert.equal(preview.counts.ready,2);assert.equal(preview.counts.invalid,1);assert.equal(preview.rows[1].event.startTime,null);
  assert.equal((await student.agent.get('/api/events')).body.events.length,0);
  assert.equal((await mentor.agent.get(`/api/events/imports/${preview.id}`).expect(200)).body.rows.length,3);
  await student.agent.get(`/api/events/imports/${preview.id}`).expect(403);await other.agent.get(`/api/events/imports/${preview.id}`).expect(404);
  assert.ok((await mentor.agent.get('/api/events/imports')).body.some(i=>i.id===preview.id));
});
test('publication requires review, valid rows, and the owning instructor',async()=>{
  await post(mentor,'/events/import/confirm').send({importId:preview.id,rowNumbers:[2]}).expect(400);
  await post(mentor,'/events/import/confirm').send({importId:preview.id,rowNumbers:[4],reviewConfirmed:true}).expect(400);
  await post(student,'/events/import/confirm').send({importId:preview.id,rowNumbers:[2],reviewConfirmed:true}).expect(403);
  await post(other,'/events/import/confirm').send({importId:preview.id,rowNumbers:[2],reviewConfirmed:true}).expect(404);
  assert.equal((await student.agent.get('/api/events')).body.events.length,0);
});
test('publication preserves dates and unknown times, isolates cohorts, and awards no points',async()=>{
  const result=(await post(mentor,'/events/import/confirm').send({importId:preview.id,rowNumbers:[2,3],reviewConfirmed:true}).expect(200)).body;
  assert.equal(result.published,2);
  const feed=(await student.agent.get('/api/events').expect(200)).body;
  assert.equal(feed.events.length,2);assert.equal(feed.events[0].startDate,'2030-11-02');
  assert.equal(feed.events[0].startTime,'09:00:00');assert.equal(feed.events[1].startTime,null);
  assert.equal((await other.agent.get('/api/events')).body.events.length,0);
  assert.equal((await student.agent.get('/api/progress')).body.totalPoints,0);
  assert.equal((await mentor.agent.get(`/api/events/imports/${preview.id}`)).body.counts.published,2);
});
test('repeat confirmation and re-upload do not duplicate events',async()=>{
  const result=(await post(mentor,'/events/import/confirm').send({importId:preview.id,rowNumbers:[2,3],reviewConfirmed:true}).expect(200)).body;
  assert.deepEqual(result,{published:0,skipped:2});
  assert.equal((await upload(mentor,csv(row('New valid workshop'))).expect(201)).body.counts.duplicate,1);
  assert.equal((await student.agent.get('/api/events')).body.events.length,2);
});
test('simultaneous identical publications create one record',async()=>{
  const data=csv(row('Concurrent import','2030-11-08','11 AM','https://example.org/concurrent'));
  const a=(await upload(mentor,data).expect(201)).body,b=(await upload(mentor,data).expect(201)).body;
  const results=await Promise.all([a,b].map(p=>post(mentor,'/events/import/confirm').send({importId:p.id,rowNumbers:[2],reviewConfirmed:true})));
  assert.ok(results.every(r=>r.status===200));assert.equal(results.reduce((sum,r)=>sum+r.body.published,0),1);
  assert.equal((await pool.query("SELECT COUNT(*)::int AS count FROM opportunities WHERE title='Concurrent import'")).rows[0].count,1);
});
test('database restart retains previews and published events',async()=>{
  await pool.end();await database.database.stop();database=await startDevelopmentDatabase(dir,await availablePort());
  pool=await createPool(getConfig({DATABASE_URL:database.databaseUrl,DATA_DIR:dir,NODE_ENV:'test',LOCAL_DB_ENGINE:database.engine}));await migrate(pool);
  assert.equal((await pool.query('SELECT COUNT(*)::int AS count FROM opportunities')).rows[0].count,3);
  assert.equal((await pool.query('SELECT jsonb_array_length(rows) AS count FROM opportunity_imports WHERE id=$1',[preview.id])).rows[0].count,3);
});
test('fictional event seeding is repeatable and does not recreate the examples',async()=>{
  await seedDemoOpportunities(pool);await seedDemoOpportunities(pool);
  const demos=(await pool.query('SELECT COUNT(*)::int AS count FROM opportunities WHERE is_demo')).rows[0].count;
  assert.equal(demos,3);
});
