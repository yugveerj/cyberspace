import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { PROJECT_ROOT } from '../config.js';
import { transaction } from '../db.js';
import { HttpError,requireRole,uuid } from '../security.js';
import { parseEventCsv,arizonaToday } from './event-import.js';
import { DEMO_COHORT } from '../seed.js';

function publicEvent(row) {
  return {id:row.id,title:row.title,itemType:row.item_type,organizer:row.organizer,
    startDate:row.start_date,endDate:row.end_date,startTime:row.start_time,endTime:row.end_time,
    timeZone:row.time_zone,location:row.location,format:row.format,cost:row.cost,
    description:row.description,whyUseful:row.why_useful,sourceUrl:row.source_url,
    registrationUrl:row.registration_url,tags:row.tags,isDemo:Boolean(row.is_demo),publishedAt:row.published_at};
}

export async function listOpportunities(db,user) {
  const {rows}=await db.query(`SELECT o.id,o.title,o.item_type,o.organizer,o.location,o.format,o.cost,o.description,o.why_useful,
    o.source_url,o.registration_url,o.tags,o.is_demo,o.published_at,o.start_date,o.end_date,o.start_time,o.end_time,so.status AS my_status
    FROM opportunities o LEFT JOIN student_opportunities so ON so.opportunity_id=o.id AND so.student_id=$2
    WHERE o.cohort_id=$1 ORDER BY o.start_date,o.start_time NULLS LAST,o.title`,[user.cohort_id,user.id]);
  return {today:arizonaToday(),events:rows.map(row=>({...publicEvent(row),myStatus:row.my_status ?? null}))};
}

// Students mark an opportunity as interested or completed. Marks never award points.
export async function markOpportunity(db,user,id,status) {
  requireRole(user,'student'); uuid(id);
  if(status!==null && !['interested','completed'].includes(status)) throw new HttpError(400,'Status must be interested, completed, or null.');
  const found=await db.query('SELECT 1 FROM opportunities WHERE id=$1 AND cohort_id=$2',[id,user.cohort_id]);
  if(!found.rowCount) throw new HttpError(404,'Opportunity not found.');
  if(status===null) await db.query('DELETE FROM student_opportunities WHERE student_id=$1 AND opportunity_id=$2',[user.id,id]);
  else await db.query(`INSERT INTO student_opportunities (student_id,opportunity_id,status) VALUES ($1,$2,$3)
    ON CONFLICT (student_id,opportunity_id) DO UPDATE SET status=excluded.status,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')`,[user.id,id,status]);
}

export async function createOpportunityImport(db,user,file,isDemo=false) {
  requireRole(user,'instructor');
  if(!file || !file.originalname.toLowerCase().endsWith('.csv')) throw new HttpError(400,'Choose a .csv file. You can download a sample from this page.');
  const checked=parseEventCsv(file.buffer);
  const result=await db.query(`INSERT INTO opportunity_imports (cohort_id,created_by,filename,rows,file_warnings,is_demo)
    VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,[user.cohort_id,user.id,path.basename(file.originalname).slice(0,200),JSON.stringify(checked.rows),JSON.stringify(checked.warnings),isDemo]);
  return getOpportunityImport(db,user,result.rows[0].id);
}

async function ownImport(client,user,id) {
  requireRole(user,'instructor'); uuid(id);
  const {rows}=await client.query(`SELECT * FROM opportunity_imports WHERE id=$1 AND created_by=$2 AND cohort_id=$3`,[id,user.id,user.cohort_id]);
  if(!rows.length) throw new HttpError(404,'Import not found.');
  return {...rows[0],rows:JSON.parse(rows[0].rows),file_warnings:JSON.parse(rows[0].file_warnings)};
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

export async function getOpportunityImport(db,user,id) {
  const batch=await ownImport(db,user,id);
  const rows=await previewRows(db,user,batch);
  return {id:batch.id,filename:batch.filename,createdAt:batch.created_at,isDemo:Boolean(batch.is_demo),warnings:batch.file_warnings,rows,
    counts:{total:rows.length,ready:rows.filter(r=>r.status==='ready').length,invalid:rows.filter(r=>r.status==='invalid').length,
      duplicate:rows.filter(r=>r.status==='duplicate').length,published:rows.filter(r=>r.status==='published').length}};
}

export async function listOpportunityImports(db,user) {
  requireRole(user,'instructor');
  const {rows}=await db.query('SELECT id,filename,created_at,json_array_length(rows) AS total FROM opportunity_imports WHERE created_by=$1 AND cohort_id=$2 ORDER BY created_at DESC LIMIT 20',[user.id,user.cohort_id]);
  return rows.map(r=>({id:r.id,filename:r.filename,createdAt:r.created_at,total:r.total}));
}

export async function publishOpportunityImport(db,user,body) {
  requireRole(user,'instructor');
  const id=uuid(body?.importId), selected=body?.rowNumbers;
  if(body.reviewConfirmed!==true) throw new HttpError(400,'Review the sources and details, then confirm the publication checkbox.');
  if(!Array.isArray(selected) || !selected.length || selected.length>200 || selected.some(n=>!Number.isInteger(n) || n<2)) throw new HttpError(400,'Select between 1 and 200 valid CSV row numbers.');
  return transaction(db,async client=>{
    const batch=await ownImport(client,user,id);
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

// The demo cohort gets real upcoming events from db/seed/upcoming-events.csv, published by Casey.
export const UPCOMING_EVENTS_FILE='Upcoming events.csv';
export async function seedDemoOpportunities(db) {
  const user=(await db.query("SELECT * FROM users WHERE cohort_id=$1 AND email='casey@example.test'",[DEMO_COHORT])).rows[0];
  if(!user) return;
  const exists=await db.query('SELECT id FROM opportunity_imports WHERE cohort_id=$1 AND filename=$2',[DEMO_COHORT,UPCOMING_EVENTS_FILE]);
  if(exists.rowCount) return;
  const buffer=await readFile(path.join(PROJECT_ROOT,'db','seed','upcoming-events.csv'));
  const preview=await createOpportunityImport(db,user,{originalname:UPCOMING_EVENTS_FILE,buffer});
  await publishOpportunityImport(db,user,{importId:preview.id,rowNumbers:preview.rows.map(r=>r.rowNumber),reviewConfirmed:true});
}
