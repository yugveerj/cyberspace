import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { hashPassword, newToken } from './security.js';
import { transaction } from './db.js';

export const DEMO_COHORT = 'b2908a18-88a8-4288-a8a1-39289b6dacb1';
export async function seedDemo(db,dataDir) {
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
  await transaction(db,async client => {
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
    // Point values from Shannon's Feature 1 tracker (2-10 scale).
    const items = [
      ['Earn a cybersecurity certification','Finish a certification such as Google Cybersecurity, Security+, or Palo Alto fundamentals. Upload the certificate or link to your badge.',8],
      ['Attend a networking event','Go to a cybersecurity club meeting, meetup, or professional event. Write two things you learned and who you talked to.',4],
      ['Attend a job or career fair','Visit a career fair and talk to at least one employer about cybersecurity roles. Note the company and what they look for.',5],
      ['Complete a cybersecurity internship','Finish an internship in a security role. Upload an offer letter, a supervisor note, or a short summary of your work.',10],
      ['Compete in a hackathon or CTF','Take part in a hackathon or capture-the-flag event. Link your team page or write up one challenge you solved.',7],
      ['Attend a cybersecurity workshop','Attend a workshop or watch a recorded training session. Describe two skills you practiced.',3],
    ];
    const activityIds = [];
    for (const [title,instructions,defaultPoints] of items) {
      const result = await client.query('INSERT INTO activities (cohort_id,created_by,title,instructions,default_points) VALUES ($1,$2,$3,$4,$5) RETURNING id',[DEMO_COHORT,instructor,title,instructions,defaultPoints]);
      activityIds.push(result.rows[0].id);
    }
    await client.query('INSERT INTO activities (cohort_id,created_by,title,instructions,default_points) VALUES ($1,$2,$3,$4,5)',[other,users['other@example.test'],'Private cohort activity','Only members of the separate cohort should see this activity.']);
    const submission = (await client.query("INSERT INTO submissions (activity_id,student_id,version,notes,status) VALUES ($1,$2,1,$3,'approved') RETURNING id",
      [activityIds[5],users['eli@example.test'],'I attended the campus incident response workshop and practiced log triage and writing a short incident summary.'])).rows[0].id;
    const review = (await client.query("INSERT INTO reviews (submission_id,reviewer_id,decision,feedback,awarded_points) VALUES ($1,$2,'approved',$3,3) RETURNING id",[submission,instructor,'Good summary of both skills.'])).rows[0].id;
    await client.query('INSERT INTO activity_credits (student_id,activity_id,review_id,awarded_points) VALUES ($1,$2,$3,3)',[users['eli@example.test'],activityIds[5],review]);
  });
  return accounts;
}
