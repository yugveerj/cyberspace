import path from 'node:path';
import { transaction } from './db.js';
import { HttpError,requireRole,uuid } from './security.js';
import { parseEventCsv,arizonaToday,sampleEventCsv } from './event-import.js';
import { DEMO_COHORT } from './seed.js';

function publicEvent(row) {
  return {id:row.id,title:row.title,itemType:row.item_type,organizer:row.organizer,
    startDate:row.start_date,endDate:row.end_date,startTime:row.start_time,endTime:row.end_time,
    timeZone:row.time_zone,location:row.location,format:row.format,cost:row.cost,
    description:row.description,whyUseful:row.why_useful,sourceUrl:row.source_url,
    registrationUrl:row.registration_url,tags:row.tags,isDemo:row.is_demo,publishedAt:row.published_at};
}

// Cast dates to text so JavaScript/browser time zones cannot shift the day.
export async function listOpportunities(pool,user) {
  const {rows}=await pool.query(`SELECT id,title,item_type,organizer,location,format,cost,description,why_useful,
    source_url,registration_url,tags,is_demo,published_at,start_date::text AS start_date,end_date::text AS end_date,
    start_time::text AS start_time,end_time::text AS end_time FROM opportunities
    WHERE cohort_id=$1 ORDER BY start_date,start_time NULLS LAST,title`,[user.cohort_id]);
  return {today:arizonaToday(),events:rows.map(publicEvent)};
}

export async function createOpportunityImport(pool,user,file,isDemo=false) {
  requireRole(user,'instructor');
  if(!file || !file.originalname.toLowerCase().endsWith('.csv')) throw new HttpError(400,'Choose a .csv file. You can download a sample from this page.');
  const checked=parseEventCsv(file.buffer);
  const result=await pool.query(`INSERT INTO opportunity_imports (cohort_id,created_by,filename,rows,file_warnings,is_demo)
    VALUES ($1,$2,$3,$4::jsonb,$5::jsonb,$6) RETURNING id`,[user.cohort_id,user.id,path.basename(file.originalname).slice(0,200),JSON.stringify(checked.rows),JSON.stringify(checked.warnings),isDemo]);
  return getOpportunityImport(pool,user,result.rows[0].id);
}

async function ownImport(client,user,id,lock=false) {
  requireRole(user,'instructor'); uuid(id);
  const {rows}=await client.query(`SELECT * FROM opportunity_imports WHERE id=$1 AND created_by=$2 AND cohort_id=$3${lock?' FOR UPDATE':''}`,[id,user.id,user.cohort_id]);
  if(!rows.length) throw new HttpError(404,'Import not found.');
  return rows[0];
}

async function previewRows(client,user,batch) {
  const existing=(await client.query('SELECT fingerprint,import_id,row_number FROM opportunities WHERE cohort_id=$1',[user.cohort_id])).rows;
  const matches=new Map(existing.map(row=>[row.fingerprint,row]));
  return batch.rows.map(row=>{
    const found=matches.get(row.fingerprint);
    const status=row.errors.length?'invalid':found?.import_id===batch.id && found.row_number===row.rowNumber?'published':row.duplicateInFile || found?'duplicate':'ready';
    return {...row,status,canPublish:status==='ready'};
  });
}

export async function getOpportunityImport(pool,user,id) {
  const batch=await ownImport(pool,user,id);
  const rows=await previewRows(pool,user,batch);
  return {id:batch.id,filename:batch.filename,createdAt:batch.created_at,isDemo:batch.is_demo,warnings:batch.file_warnings,rows,
    counts:{total:rows.length,ready:rows.filter(r=>r.status==='ready').length,invalid:rows.filter(r=>r.status==='invalid').length,
      duplicate:rows.filter(r=>r.status==='duplicate').length,published:rows.filter(r=>r.status==='published').length}};
}

export async function listOpportunityImports(pool,user) {
  requireRole(user,'instructor');
  const {rows}=await pool.query('SELECT id,filename,created_at,jsonb_array_length(rows) AS total FROM opportunity_imports WHERE created_by=$1 AND cohort_id=$2 ORDER BY created_at DESC LIMIT 20',[user.id,user.cohort_id]);
  return rows.map(r=>({id:r.id,filename:r.filename,createdAt:r.created_at,total:r.total}));
}

export async function publishOpportunityImport(pool,user,body) {
  requireRole(user,'instructor');
  const id=uuid(body?.importId), selected=body?.rowNumbers;
  if(body.reviewConfirmed!==true) throw new HttpError(400,'Review the sources and details, then confirm the publication checkbox.');
  if(!Array.isArray(selected) || !selected.length || selected.length>200 || selected.some(n=>!Number.isInteger(n) || n<2)) throw new HttpError(400,'Select between 1 and 200 valid CSV row numbers.');
  return transaction(pool,async client=>{
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[`opportunities:${user.cohort_id}`]);
    const batch=await ownImport(client,user,id,true);
    const rows=await previewRows(client,user,batch), wanted=[...new Set(selected)].map(number=>rows.find(row=>row.rowNumber===number));
    if(wanted.some(row=>!row || row.status==='invalid')) throw new HttpError(400,'An invalid or unknown row was selected. Correct the CSV and preview it again.');
    let published=0,skipped=0;
    for(const row of wanted) {
      if(row.status!=='ready') { skipped++; continue; }
      const e=row.event;
      const result=await client.query(`INSERT INTO opportunities
        (cohort_id,import_id,row_number,fingerprint,item_type,title,organizer,start_date,end_date,start_time,end_time,time_zone,
         location,format,cost,description,why_useful,source_url,registration_url,tags,is_demo,published_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)
        ON CONFLICT (cohort_id,fingerprint) DO NOTHING RETURNING id`,
        [user.cohort_id,id,row.rowNumber,row.fingerprint,e.itemType,e.title,e.organizer,e.startDate,e.endDate,e.startTime,e.endTime,e.timeZone,
          e.location,e.format,e.cost,e.description,e.whyUseful,e.sourceUrl,e.registrationUrl,e.tags,batch.is_demo,user.id]);
      if(result.rowCount) published++; else skipped++;
    }
    return {published,skipped};
  });
}

export async function seedDemoOpportunities(pool) {
  const user=(await pool.query("SELECT * FROM users WHERE cohort_id=$1 AND email='casey@example.test'",[DEMO_COHORT])).rows[0];
  if(!user) return;
  const exists=await pool.query("SELECT id FROM opportunity_imports WHERE cohort_id=$1 AND filename='Fictional demo opportunities.csv'",[DEMO_COHORT]);
  if(exists.rowCount) return;
  const preview=await createOpportunityImport(pool,user,{originalname:'Fictional demo opportunities.csv',buffer:Buffer.from(sampleEventCsv())},true);
  await publishOpportunityImport(pool,user,{importId:preview.id,rowNumbers:preview.rows.map(r=>r.rowNumber),reviewConfirmed:true});
}
