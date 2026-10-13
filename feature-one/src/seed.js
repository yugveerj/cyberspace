import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { hashPassword, newToken } from './security.js';
import { transaction } from './db.js';

export const DEMO_COHORT = 'b2908a18-88a8-4288-a8a1-39289b6dacb1';
export async function seedDemo(pool,dataDir) {
  const file = path.join(dataDir,'demo-accounts.json');
  let accounts;
  try { accounts = JSON.parse(await readFile(file,'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (!accounts) {
    accounts = [
      { name:'Maya Chen', email:'maya@example.test', role:'student', alias:'Cipher Fox', visible:true },
      { name:'Eli Brooks', email:'eli@example.test', role:'student', alias:'Packet Owl', visible:true },
      { name:'Casey Morgan', email:'casey@example.test', role:'instructor', alias:'Mentor', visible:true },
      { name:'Other Cohort Mentor', email:'other@example.test', role:'instructor', alias:'Other Mentor', visible:false },
    ].map(a => ({ ...a, password:newToken().slice(0,20) }));
    await writeFile(file,JSON.stringify(accounts,null,2),{ mode:0o600,flag:'wx' });
  }
  await transaction(pool,async client => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext('cyberspace:demo-seed'))");
    const existing = await client.query('SELECT id FROM cohorts WHERE id=$1',[DEMO_COHORT]);
    if (existing.rowCount) return;
    await client.query('INSERT INTO cohorts (id,name) VALUES ($1,$2)',[DEMO_COHORT,'Cyber Workforce · Fall 2026 (demo)']);
    const other = (await client.query("INSERT INTO cohorts (name) VALUES ('Separate cohort (demo)') RETURNING id")).rows[0].id;
    const users = {};
    for (const a of accounts) {
      const result = await client.query('INSERT INTO users (cohort_id,name,email,password_hash,role,leaderboard_alias) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
        [a.visible ? DEMO_COHORT : other,a.name,a.email,await hashPassword(a.password),a.role,a.alias]);
      users[a.email] = result.rows[0].id;
    }
    const instructor = users['casey@example.test'];
    const items = [
      ['Spot a phishing email','Analyze a fictional suspicious email. Identify at least three warning signs and explain how you would report it. Submit your written analysis or a screenshot with notes.',50],
      ['Build a safer account','Use a practice account to enable multi-factor authentication. Explain your choice of second factor and your recovery plan. Never upload real passwords or recovery codes.',75],
      ['Practice a network investigation','In an authorized training lab, inspect a supplied packet capture. Describe the source, destination, and two observations supported by evidence. Upload a report or link to your lab write-up.',100],
      ['Attend a cybersecurity workshop','Attend a relevant workshop or use a recorded training session. Submit a participation link or document and describe two skills you practiced.',40],
    ];
    const activityIds = [];
    for (const [title,instructions,defaultPoints] of items) {
      const result = await client.query('INSERT INTO activities (cohort_id,created_by,title,instructions,default_points) VALUES ($1,$2,$3,$4,$5) RETURNING id',[DEMO_COHORT,instructor,title,instructions,defaultPoints]);
      activityIds.push(result.rows[0].id);
    }
    await client.query('INSERT INTO activities (cohort_id,created_by,title,instructions,default_points) VALUES ($1,$2,$3,$4,25)',[other,users['other@example.test'],'Private cohort activity','Only members of the separate cohort should see this activity.']);
    const submission = (await client.query("INSERT INTO submissions (activity_id,student_id,version,notes,status) VALUES ($1,$2,1,$3,'approved') RETURNING id",
      [activityIds[0],users['eli@example.test'],'The message uses an unexpected sender domain, pressure to act immediately, and a suspicious login link. I would report it through the practice help desk.'])).rows[0].id;
    const review = (await client.query("INSERT INTO reviews (submission_id,reviewer_id,decision,feedback,awarded_points) VALUES ($1,$2,'approved',$3,50) RETURNING id",[submission,instructor,'Clear analysis with three specific warning signs.'])).rows[0].id;
    await client.query('INSERT INTO activity_credits (student_id,activity_id,review_id,awarded_points) VALUES ($1,$2,$3,50)',[users['eli@example.test'],activityIds[0],review]);
  });
  return accounts;
}
