import { createHash } from 'node:crypto';
import { parse } from 'csv-parse/sync';
import { HttpError } from '../security.js';

export const MAX_EVENT_ROWS = 200;
export const MAX_EVENT_FILE_BYTES = 1024 * 1024;

// Different familiar column names are translated into our one event format.
const aliases = {
  title:['title','event','eventname','eventtitle','name'],
  start_date:['startdate','eventdate','date','deadline'],
  end_date:['enddate'], start_time:['starttime','eventtime','time'], end_time:['endtime'],
  time_zone:['timezone','zone'], source_url:['sourceurl','source','url','link','website','eventlink'],
  registration_url:['registrationurl','registrationlink','registration'],
  why_useful:['whyuseful','whyitsuseful','whyisituseful','benefit','relevance','reason'],
  description:['description','summary','details'], organizer:['organizer','host','hostedby'],
  location:['location','venue'], format:['format','mode'], cost:['cost','price','costdetails'],
  item_type:['itemtype','type','category'], tags:['tags','focus','topics']
};
const fieldNames = Object.keys(aliases);
const headerKey = value => value.toLowerCase().replace(/[^a-z0-9]/g,'');
const unknown = value => /^(?:tbd|unknown|not published|not specified|confirm during registration|time to be confirmed|n\/a)$/i.test(value);

export function arizonaToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US',{timeZone:'America/Phoenix',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const get = type => parts.find(p => p.type===type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return false;
  const d = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(d.valueOf()) && d.toISOString().slice(0,10)===value;
}

function readTime(value, label, errors) {
  if (!value || unknown(value)) return null;
  const match = value.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!match) { errors.push(`${label}: use HH:MM or a time such as 9:00 AM; use separate start/end columns.`); return null; }
  let hour = Number(match[1]);
  const minute = Number(match[2] || 0), period = match[3]?.toUpperCase();
  if (minute>59 || (period ? hour<1 || hour>12 : hour>23)) { errors.push(`${label} is not a valid time.`); return null; }
  if (period) hour = hour%12 + (period==='PM' ? 12 : 0);
  return `${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}`;
}

function readUrl(value, label, errors, required = false) {
  if (!value) { if(required) errors.push(`${label} is required; include the full URL, not a link label.`); return null; }
  try {
    const url = new URL(value);
    if (!['http:','https:'].includes(url.protocol) || url.username || url.password || value.length>2048) throw new Error();
    return url.href;
  } catch { errors.push(`${label} must be a full HTTP/HTTPS URL without embedded credentials.`); return null; }
}

export function opportunityFingerprint(event) {
  const url = new URL(event.sourceUrl);
  url.hash='';
  for (const key of [...url.searchParams.keys()]) if(key.toLowerCase().startsWith('utm_')) url.searchParams.delete(key);
  const key = [event.title.toLowerCase().replace(/\s+/g,' ').trim(),event.startDate,event.startTime || '',url.href].join('|');
  return createHash('sha256').update(key).digest('hex');
}

export function parseEventCsv(buffer, today = arizonaToday()) {
  if (buffer.length>MAX_EVENT_FILE_BYTES) throw new HttpError(413,'Event CSV files must be 1 MB or smaller.');
  let source;
  try { source=new TextDecoder('utf-8',{fatal:true}).decode(buffer); } catch { throw new HttpError(400,'Save the file as UTF-8 CSV and try again.'); }
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(source)) throw new HttpError(400,'Upload a plain UTF-8 CSV file.');
  let records;
  try { records=parse(source,{bom:true,skip_empty_lines:true,trim:true,max_record_size:30000}); }
  catch { throw new HttpError(400,'The CSV could not be read. Check its commas, quotation marks, and column counts.'); }
  if(records.length<2) throw new HttpError(400,'Include a header row and at least one opportunity.');
  if(records.length-1>MAX_EVENT_ROWS) throw new HttpError(400,`Upload at most ${MAX_EVENT_ROWS} opportunity rows at once.`);

  const headers=records.shift(), mapping={}, warnings=[], seen=new Set();
  headers.forEach((header,index) => {
    const key=headerKey(header), field=fieldNames.find(name=>aliases[name].includes(key));
    if(!key || seen.has(key)) throw new HttpError(400,'Every column needs a unique, nonempty header.');
    seen.add(key);
    if(!field) { warnings.push(`Unused column: ${header.slice(0,80)}`); return; }
    if(mapping[field]!==undefined) throw new HttpError(400,`Two columns map to ${field}. Keep one or rename the other.`);
    mapping[field]=index;
  });
  for(const field of ['title','start_date','why_useful']) if(mapping[field]===undefined) throw new HttpError(400,`Missing column: ${field}. Download the sample CSV for the supported format.`);
  if(mapping.source_url===undefined && mapping.registration_url===undefined) throw new HttpError(400,'Include source_url or registration_url with full event links.');

  const fingerprints=new Set();
  const rows=records.map((values,index) => {
    const get=field=>String(values[mapping[field]] || '').trim();
    const errors=[], rowWarnings=[];
    const title=get('title'), startDate=get('start_date'), endDate=get('end_date') || startDate;
    const whyUseful=get('why_useful');
    if(title.length<3 || title.length>200) errors.push('Title must contain 3–200 characters.');
    if(!validDate(startDate)) errors.push('Start date is required in YYYY-MM-DD format and must be a real date.');
    if(!validDate(endDate)) errors.push('End date must be a real date in YYYY-MM-DD format.');
    if(validDate(startDate) && validDate(endDate) && endDate<startDate) errors.push('End date cannot be before the start date.');
    if(whyUseful.length<1 || whyUseful.length>2000) errors.push('Include why_useful (up to 2,000 characters).');
    const startTime=readTime(get('start_time'),'Start time',errors), endTime=readTime(get('end_time'),'End time',errors);
    if(endTime && !startTime) errors.push('Provide a start time when an end time is supplied.');
    if(startDate===endDate && startTime && endTime && endTime<startTime) errors.push('End time cannot be before the start time on the same date.');
    if(!startTime) rowWarnings.push('Time is unknown; students will see “Time to be confirmed.”');
    const zone=get('time_zone');
    if(zone && !/^(?:America\/Phoenix|MST|Arizona(?:\/MST)?|UTC[-−]0?7(?::00)?)$/i.test(zone)) errors.push('This draft expects Arizona/MST times. Convert times to America/Phoenix before uploading.');
    if(!zone && startTime) rowWarnings.push('No time zone supplied; this import treats the time as Arizona/MST.');
    const registrationUrl=readUrl(get('registration_url'),'Registration URL',errors);
    const sourceUrl=readUrl(get('source_url') || get('registration_url'),'Source URL',errors,true);
    const itemType=(get('item_type') || 'event').toLowerCase();
    if(!['event','deadline','reminder'].includes(itemType)) errors.push('Item type must be event, deadline, or reminder. Put topics such as SOC in tags.');
    const limits={organizer:200,location:500,format:100,cost:300,description:3000,tags:500};
    for(const [field,max] of Object.entries(limits)) if(get(field).length>max) errors.push(`${field} must contain at most ${max} characters.`);
    if(validDate(endDate) && endDate<today) rowWarnings.push('This opportunity has ended. It will appear under Past after publication.');
    const event={title,startDate,endDate,startTime,endTime,timeZone:'America/Phoenix',sourceUrl,registrationUrl,whyUseful,itemType,
      organizer:get('organizer'),location:get('location'),format:get('format'),cost:get('cost'),description:get('description'),tags:get('tags')};
    let fingerprint=null, duplicateInFile=false;
    if(!errors.length) {
      fingerprint=opportunityFingerprint(event);
      duplicateInFile=fingerprints.has(fingerprint);
      fingerprints.add(fingerprint);
      if(duplicateInFile) rowWarnings.push('This is an exact repeat of an earlier valid row in this file.');
    }
    return {rowNumber:index+2,event,errors,warnings:rowWarnings,fingerprint,duplicateInFile};
  });
  return {rows,warnings};
}

export function sampleEventCsv(today = arizonaToday()) {
  const day = offset => {const d=new Date(`${today}T12:00:00Z`); d.setUTCDate(d.getUTCDate()+offset); return d.toISOString().slice(0,10);};
  const rows=[
    ['item_type','title','start_date','end_date','start_time','end_time','time_zone','organizer','format','location','cost','source_url','registration_url','description','why_useful','tags'],
    ['event','Demo: Getting started in security operations',day(2),'','10:00 AM','11:00 AM','America/Phoenix','Fictional training organizer','Virtual','Online','Free','https://example.org/demo-soc','','Fictional example for the CyberSpace presentation.','Explore SOC careers and practice explaining what an entry-level analyst does.','SOC; Career exploration'],
    ['event','Demo: Arizona cybersecurity networking evening',day(4),'','','','America/Phoenix','Fictional student network','In person','Tucson - fictional venue','Confirm with organizer','https://example.org/demo-networking','','Fictional example; the actual time is not known.','Practice introducing your interests and learning from cybersecurity professionals.','Networking'],
    ['deadline','Demo: Student cybersecurity scholarship',day(7),'','10:59 PM','','America/Phoenix','Fictional scholarship program','Online','Online application','Not specified','https://example.org/demo-scholarship','','Fictional application deadline for demonstration.','Learn how to organize your project evidence for an application.','Scholarship']
  ];
  const quote=value=>`"${String(value).replaceAll('"','""')}"`;
  return rows.map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
}
