import { setupCareer } from './career.js';

const root = document.querySelector('#root');
const modal = document.querySelector('#modal');
const toastBox = document.querySelector('#toast');
const state = { user:null,csrfToken:null,accounts:[],page:'overview',activities:[],submissions:[],board:[],report:[],progress:null,
  events:[],eventsToday:'',eventImports:[],eventPreview:null,eventFilter:'upcoming',eventType:'all',eventSearch:'' };
const escape = value => String(value ?? '').replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date = value => new Date(value).toLocaleDateString(undefined,{ month:'short',day:'numeric',year:'numeric' });
const statusLabel = status => ({ submitted:'Awaiting review',needs_revision:'Needs revision',approved:'Approved' }[status] || 'Ready to start');
const badge = status => `<span class="pill ${escape(status)}">${statusLabel(status)}</span>`;
const button = (label,action,id='',secondary=true) => `<button class="btn ${secondary?'secondary':''} small" data-action="${action}" data-id="${escape(id)}">${label}</button>`;
const initials = name => name.split(' ').map(p => p[0]).slice(0,2).join('');
let toastTimer;
const career = setupCareer({ state,api,escape,button,header,stat,toast,showModal,render,modal });
function toast(message,error=false) {
  clearTimeout(toastTimer); toastBox.textContent=message; toastBox.className=`visible ${error?'error':''}`;
  toastTimer=setTimeout(() => toastBox.className='',4500);
}
async function api(url,options={}) {
  const headers = { ...options.headers };
  if (options.body && !(options.body instanceof FormData)) headers['Content-Type']='application/json';
  if (options.method && options.method !== 'GET' && state.csrfToken) headers['X-CSRF-Token']=state.csrfToken;
  const response = await fetch(`/api${url}`,{ ...options,headers,credentials:'same-origin' });
  const result = await response.json();
  if (!response.ok) {
    if (response.status===401 && state.user) { state.user=null; renderLogin(); }
    throw new Error(result.error || 'Request failed.');
  }
  return result;
}
async function load() {
  [state.activities,state.submissions,state.board] = await Promise.all([api('/activities'),api('/submissions'),api('/leaderboard')]);
  if (state.user.role==='student') state.progress=await api('/progress');
  else state.report=await api('/cohort/report');
  const opportunities=await api('/events'); state.events=opportunities.events; state.eventsToday=opportunities.today;
  state.eventImports=state.user.role==='instructor'?await api('/events/imports'):[];
  await career.load();
  render();
}
function renderLogin() {
  root.innerHTML=`<main class="login"><section class="login-intro"><div class="brand"><span class="brand-mark">◇</span> CyberSpace</div><div><div class="eyebrow">Cyber workforce · Activity hub</div><h1>Build your skills.<br>Show your progress.</h1><p>Your place to complete cybersecurity activities, share evidence, and get feedback from your instructor.</p><div class="login-steps"><div class="login-step"><span>01</span> Choose an activity and put your skills to work</div><div class="login-step"><span>02</span> Submit evidence of what you learned</div><div class="login-step"><span>03</span> Get feedback and earn activity points</div></div></div><div class="login-foot">A capstone project for cybersecurity education.</div></section><section class="login-form-area"><div class="login-box"><div class="eyebrow">Welcome to your workspace</div><h2>Sign in to CyberSpace</h2><p>Keep learning, one activity at a time.</p><form id="login-form" class="form"><label>Email<input name="email" type="email" autocomplete="username" required placeholder="you@university.edu"></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label><p class="form-error" role="alert"></p><button class="btn" type="submit">Sign in →</button></form>${state.accounts.length?`<div class="demo-accounts"><div class="eyebrow">Explore the fictional demo</div><div class="demo-buttons">${state.accounts.map((a,i) => `<button class="demo-button" data-action="demo-login" data-id="${i}"><span>${escape(a.name)}<small> · ${a.role==='instructor'?'Instructor':'Student'}</small></span><span aria-hidden="true">↗</span></button>`).join('')}</div><p>Demo accounts contain made-up student data. Your changes stay saved locally.</p></div>`:''}</div></section></main>`;
}
function nav() {
  const instructor=state.user.role==='instructor';
  return instructor ? [['overview','Review queue','◈'],['activities','Manage activities','▤'],['opportunities','Opportunities','◇'],['report','Cohort progress','◴'],['readiness','Career readiness','◎'],['portfolios','Portfolios','▣'],['leaderboard','Leaderboard','↗']] : [['overview','My activities','◈'],['opportunities','Opportunities','◇'],['skills','Skills gap','◎'],['portfolio','Portfolio','▣'],['progress','My progress','◴'],['leaderboard','Leaderboard','↗']];
}
function stat(label,value,note) { return `<div class="stat"><div class="stat-label">${label}</div><div class="stat-value">${value}</div><small>${note}</small></div>`; }
function header(title,subtitle,action='') { return `<div class="page-header"><div><div class="eyebrow">${state.user.role==='instructor'?'Instructor workspace':'Your learning journey'}</div><h1>${title}</h1><p>${subtitle}</p></div>${action}</div>`; }
function render() {
  const links=nav();
  let body;
  if (state.page==='opportunities') body=renderOpportunities();
  else if (state.page==='leaderboard') body=renderLeaderboard();
  else if (state.page==='skills') body=career.renderSkillsGap();
  else if (state.page==='portfolio') body=career.renderPortfolio();
  else if (state.page==='readiness') body=career.renderCohortGap();
  else if (state.page==='portfolios') body=career.renderCohortPortfolios();
  else if (state.user.role==='student') body=state.page==='progress'?renderProgress():renderStudent();
  else body=state.page==='activities'?renderManage():state.page==='report'?renderReport():renderQueue();
  root.innerHTML=`<div class="shell"><aside class="sidebar"><div class="brand"><span class="brand-mark">◇</span> CyberSpace</div><div class="eyebrow">Activity hub<br>Learn · Practice · Progress</div><nav aria-label="Main navigation">${links.map(([page,label,symbol]) => `<button class="nav-btn ${state.page===page?'active':''}" data-action="nav" data-id="${page}" ${state.page===page?'aria-current="page"':''}><span class="nav-symbol" aria-hidden="true">${symbol}</span>${label}</button>`).join('')}</nav><div class="sidebar-foot"><p>Small steps build strong skills.<br>Make your next activity count.</p><button class="btn" data-action="logout">Sign out</button></div></aside><div class="workspace"><header class="topbar"><span class="crumb">${escape(state.user.cohort)}</span><div class="identity">${state.accounts.length?'<span class="demo-tag">DEMO</span>':''}<span class="avatar">${escape(initials(state.user.name))}</span><span>${escape(state.user.name)}<small>${state.user.role==='instructor'?'Instructor':'Student'} workspace</small></span><button class="btn quiet small" data-action="logout">Sign out</button></div></header><main class="content">${body}</main></div></div>`;
}
function renderStudent() {
  const p=state.progress;
  return `${header(`Welcome back, ${escape(state.user.name.split(' ')[0])}.`,'Choose your next activity, submit your work, and keep moving forward.',button('Refresh','refresh'))}<div class="hero"><div><h2>Your next step starts here.</h2><p>Share a link, a file, or a written explanation as evidence. Your instructor reviews it before points are added to your total.</p></div><span class="hero-symbol" aria-hidden="true">◇</span></div><div class="stats">${stat('Points earned',p.totalPoints,'Awarded after instructor approval')}${stat('Activities approved',p.approved,'Your completed work')}${stat('Awaiting review',p.pending,'Submitted to your instructor')}${stat('Needs revision',p.needsRevision,'Use feedback to improve your work')}</div><div class="section-head"><h2>Your activities</h2><span>${p.activeActivities} active activities</span></div><div class="cards">${state.activities.map((a,i) => {
    const s=a.latestSubmission, canSubmit=a.active && (!s || s.status==='needs_revision');
    return `<article class="card"><div class="card-top"><span class="number-tag">ACTIVITY ${String(i+1).padStart(2,'0')}</span>${!a.active?'<span class="pill">Archived</span>':badge(s?.status)}</div><h3>${escape(a.title)}</h3><p>${escape(a.instructions)}</p>${s?.status==='needs_revision'?`<div class="feedback"><strong>Instructor feedback</strong><br>${escape(s.feedback)}</div>`:''}<div class="card-foot"><span class="points">${a.awardedPoints!==null?`${a.awardedPoints} points earned`:`${a.defaultPoints} default points`}</span><div class="actions">${s?button('History','history',a.id):''}${canSubmit?button(s?'Submit revision':'Submit evidence','submit',a.id,false):''}</div></div></article>`;
  }).join('') || '<div class="empty">Your instructor has not added activities yet.</div>'}</div>${renderHomeOpportunities()}`;
}
function renderProgress() {
  const p=state.progress;
  return `${header('Your progress.','A record of the skills you practiced and the work your instructor approved.')}<div class="stats">${stat('Points earned',p.totalPoints,'Historical awards are preserved')}${stat('Active completion',`${p.completionRate}%`,'Approved active activities / active activities')}${stat('Activities approved',p.approved,'Includes archived completed activities')}${stat('In progress',p.pending+p.needsRevision,'Awaiting review or revision')}</div><div class="panel">${state.activities.map(a => `<div class="progress-card"><div class="progress-copy"><h3>${escape(a.title)} ${!a.active?'<span class="pill">Archived</span>':''}</h3><p>${a.latestSubmission?`Last submitted ${date(a.latestSubmission.createdAt)} · Version ${a.latestSubmission.version}`:'No evidence submitted yet'}</p><progress max="1" value="${a.latestSubmission?.status==='approved'?1:0}" aria-label="${escape(a.title)} approved"></progress></div>${badge(a.latestSubmission?.status)}<span class="points">${a.awardedPoints??0} pts</span>${a.latestSubmission?button('History','history',a.id):''}</div>`).join('') || '<div class="empty">No activities yet.</div>'}</div>`;
}
function renderLeaderboard() {
  return `${header('Cohort leaderboard.','Compare progress using display aliases. Student names and emails are hidden here.')}<div class="panel"><div class="panel-title"><h2>Every activity counts</h2><p>Points come from instructor-approved work. Equal totals share a rank.</p></div><div class="table-wrap"><table><thead><tr><th>Rank</th><th>Learner alias</th><th>Approved</th><th>Points earned</th></tr></thead><tbody>${state.board.map(r => `<tr class="${r.isYou?'you':''}"><td class="rank">${r.rank}</td><td><strong>${escape(r.alias)} ${r.isYou?'<span class="pill approved">You</span>':''}</strong></td><td>${r.completed} activities</td><td><strong>${r.points} pts</strong></td></tr>`).join('')}</tbody></table></div></div><p class="hint">Aliases reduce exposure of identity; they do not make activity records anonymous.</p>`;
}
function renderQueue() {
  const pending=state.submissions.filter(s => s.isLatest && s.status==='submitted');
  const latest=state.submissions.filter(s => s.isLatest);
  const total=state.report.reduce((sum,s) => sum+s.totalPoints,0);
  return `${header('Make learning count.','Review submitted evidence, share useful feedback, and award points.',button('Refresh','refresh'))}<div class="stats">${stat('Awaiting review',pending.length,'Latest submitted versions')}${stat('Active learners',state.report.length,'Students in your cohort')}${stat('Activities approved',latest.filter(s => s.status==='approved').length,'One completion per learner / activity')}${stat('Cohort points',total,'Total points awarded')}</div><div class="section-head"><h2>Review queue</h2><span>${pending.length} submissions waiting</span></div><div class="panel"><div class="table-wrap"><table><thead><tr><th>Student / activity</th><th>Submitted</th><th>Default points</th><th>Action</th></tr></thead><tbody>${pending.map(s => `<tr><td><strong>${escape(s.studentName)}</strong>${escape(s.activityTitle)}</td><td>${date(s.createdAt)}<br><small>Version ${s.version}</small></td><td>${s.defaultPoints} pts</td><td>${button('Review evidence','review',s.id,false)}</td></tr>`).join('')}</tbody></table></div>${!pending.length?'<div class="empty">You’re all caught up.<br>New student submissions will appear here.</div>':''}</div><div class="section-head"><h2>Review history</h2><span>All reviewed versions</span></div><div class="panel"><div class="table-wrap"><table><thead><tr><th>Student / activity</th><th>Version</th><th>Decision</th><th>Points</th><th>Evidence</th></tr></thead><tbody>${state.submissions.filter(s => s.review).map(s => `<tr><td><strong>${escape(s.studentName)}</strong>${escape(s.activityTitle)}</td><td>${s.version}</td><td>${badge(s.status)}</td><td>${s.review.awardedPoints??'—'}</td><td>${button('View record','record',s.id)}</td></tr>`).join('')}</tbody></table></div></div>`;
}
function renderManage() {
  return `${header('Activities with a purpose.','Set clear instructions and default points. Existing awards stay unchanged when you edit an activity.',button('+ Add activity','create','',false))}<div class="cards">${state.activities.map((a,i) => `<article class="card"><div class="card-top"><span class="number-tag">ACTIVITY ${String(i+1).padStart(2,'0')}</span><span class="pill ${a.active?'approved':''}">${a.active?'Active':'Archived'}</span></div><h3>${escape(a.title)}</h3><p>${escape(a.instructions)}</p><div class="card-foot"><span class="points">${a.defaultPoints} default points</span>${button('Edit activity','edit',a.id)}</div></article>`).join('')}</div>`;
}
function renderReport() {
  return `${header('See the whole cohort.','Identified progress records are available only to instructors in this cohort.','<a class="btn secondary report-link" href="/api/cohort/report.csv">Download CSV ↓</a>')}<div class="panel"><div class="table-wrap"><table><thead><tr><th>Student</th><th>Points</th><th>Approved</th><th>Pending</th><th>Revisions</th><th>Active completion</th></tr></thead><tbody>${state.report.map(s => `<tr><td><strong>${escape(s.name)}</strong><small>${escape(s.email)}</small></td><td><strong>${s.totalPoints}</strong></td><td>${s.approved}</td><td>${s.pending}</td><td>${s.needsRevision}</td><td>${s.completionRate}%<progress max="100" value="${s.completionRate}" aria-label="${escape(s.name)} active completion"></progress></td></tr>`).join('')}</tbody></table></div></div>`;
}
// Opportunities use the same API helper, session, and page layout as Feature 1.
function eventDate(value) {
  return new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(`${value}T12:00:00Z`));
}
function eventTime(value) {
  if(!value) return 'Time to be confirmed';
  const [hour,minute]=value.split(':'); const h=Number(hour);
  return `${h%12 || 12}:${minute} ${h>=12?'PM':'AM'}`;
}
function eventSchedule(e) {
  const days=e.endDate!==e.startDate?`${eventDate(e.startDate)} – ${eventDate(e.endDate)}`:eventDate(e.startDate);
  return `${days} · ${eventTime(e.startTime)}${e.endTime?` – ${eventTime(e.endTime)}`:''}${e.startTime?' MST':''}`;
}
function eventTypeLabel(value) { return ({event:'Event',deadline:'Deadline',reminder:'Reminder'})[value] || value; }
function renderHomeOpportunities() {
  const upcoming=state.events.filter(e=>e.endDate>=state.eventsToday).slice(0,3);
  return `<section class="opportunity-home"><div class="section-head"><h2>Coming up</h2>${button('View all opportunities','nav','opportunities')}</div>${upcoming.length?`<div class="opportunity-home-list">${upcoming.map(e=>`<article><span class="pill approved">${eventTypeLabel(e.itemType)}</span><h3>${escape(e.title)}</h3><p>${escape(eventSchedule(e))}</p>${button('View opportunities','nav','opportunities')}</article>`).join('')}</div>`:'<div class="empty">No upcoming opportunities have been published yet.</div>'}</section>`;
}
function renderOpportunities() {
  const instructor=state.user.role==='instructor';
  if(instructor && state.eventPreview) return renderOpportunityPreview();
  const query=state.eventSearch.trim().toLowerCase();
  const events=state.events.filter(e=>{
    if(state.eventFilter==='upcoming' && e.endDate<state.eventsToday) return false;
    if(state.eventFilter==='past' && e.endDate>=state.eventsToday) return false;
    if(state.eventType!=='all' && e.itemType!==state.eventType) return false;
    return !query || [e.title,e.organizer,e.tags,e.description,e.whyUseful,e.location].some(value=>value.toLowerCase().includes(query));
  });
  const actions=instructor?`<div class="opportunity-actions"><a class="btn secondary" href="/api/events/sample.csv">Download sample CSV</a>${button('Import events','event-import','',false)}</div>`:button('Refresh','refresh');
  return `${header(instructor?'Manage opportunities':'Events & opportunities','Discover events, career opportunities, and program reminders. All times are Arizona/MST.',actions)}
    <div class="opportunity-notice">Draft feature · Cards marked “Fictional demo” are examples. Uploaded information is supplied by the instructor; check the organizer’s source for current details.</div>
    <div class="opportunity-tabs" role="group" aria-label="Opportunity dates">${[['upcoming','Upcoming'],['past','Past'],['all','All']].map(([value,label])=>`<button class="btn ${state.eventFilter===value?'':'secondary'}" data-action="event-filter" data-id="${value}" aria-pressed="${state.eventFilter===value}">${label}</button>`).join('')}</div>
    <form id="event-search-form" class="opportunity-search"><label>Search<input name="query" value="${escape(state.eventSearch)}" placeholder="Title, topic, or organizer"></label><label>Type<select name="type">${[['all','All types'],['event','Events'],['deadline','Deadlines'],['reminder','Reminders']].map(([value,label])=>`<option value="${value}" ${state.eventType===value?'selected':''}>${label}</option>`).join('')}</select></label><button class="btn secondary" type="submit">Apply filters</button><p class="form-error" role="alert"></p></form>
    <div class="section-head"><h2>${state.eventFilter==='past'?'Past opportunities':'Opportunities'}</h2><span>${events.length} shown</span></div>
    <div class="opportunity-list">${events.map(e=>`<article class="card opportunity-card"><div class="card-top"><span class="pill approved">${eventTypeLabel(e.itemType)}</span>${e.isDemo || e.title.startsWith('Demo:')?'<span class="pill demo-opportunity">Fictional demo</span>':''}</div><h3>${escape(e.title)}</h3><p class="opportunity-schedule">${escape(eventSchedule(e))}</p><p class="opportunity-meta">${escape([e.organizer,e.format,e.location].filter(Boolean).join(' · '))}</p><p class="opportunity-cost">${escape(e.cost || 'Cost not specified')}</p><p class="opportunity-benefit"><strong>Why it is useful</strong><br>${escape(e.whyUseful)}</p>${e.tags?`<p class="hint">Topics: ${escape(e.tags)}</p>`:''}<div class="opportunity-actions"><a class="btn secondary" href="${escape(e.sourceUrl)}" target="_blank" rel="noopener noreferrer">View source ↗</a>${e.registrationUrl?`<a class="btn" href="${escape(e.registrationUrl)}" target="_blank" rel="noopener noreferrer">Registration ↗</a>`:''}</div>${e.description?`<details class="opportunity-details"><summary>More details</summary><p>${escape(e.description)}</p></details>`:''}${career.opportunityMarks(e)}</article>`).join('') || '<div class="panel empty">No opportunities match these filters. Try All, clear your search, or check back after your instructor publishes a new digest.</div>'}</div>
    ${instructor?`<details class="opportunity-history"><summary>Recent CSV imports (${state.eventImports.length})</summary>${state.eventImports.length?`<div class="panel table-wrap"><table><thead><tr><th>File</th><th>Uploaded</th><th>Rows</th><th>Action</th></tr></thead><tbody>${state.eventImports.map(i=>`<tr><td>${escape(i.filename)}</td><td>${date(i.createdAt)}</td><td>${i.total}</td><td>${button('Open preview','event-resume',i.id)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="hint">Import a CSV to see its preview here.</p>'}</details>`:''}`;
}
function eventImportDialog() {
  showModal('Import opportunities','Upload Jordan’s structured event export. Each CSV row becomes one opportunity.',`<form id="event-import-form" class="form"><label>CSV file<input type="file" name="file" accept=".csv,text/csv" required><small>UTF-8 CSV · up to 1 MB and 200 rows. Dates: YYYY-MM-DD. Times must already be Arizona/MST.</small></label><p class="hint">Required columns: title, start_date, source_url (or registration_url), why_useful. Unknown times can be blank. Download the sample for all supported columns.</p><a href="/api/events/sample.csv">Download fictional sample CSV ↓</a><p class="form-error" role="alert"></p><div class="modal-actions"><button class="btn secondary" type="button" data-action="close">Cancel</button><button class="btn" type="submit">Preview file</button></div></form>`);
}
function renderOpportunityPreview() {
  const p=state.eventPreview;
  const labels={ready:'Ready for review',invalid:'Needs correction',duplicate:'Exact duplicate',published:'Published'};
  return `${header('Review imported opportunities',`${escape(p.filename)} · Nothing new is published until you confirm.`,button('Back to opportunities','event-back'))}
    <div class="opportunity-notice">Upload → Review → Publish. Check source pages and event details before publishing. Format checks do not verify that an event exists.</div>
    <div class="opportunity-summary"><span>${p.counts.total} rows</span><span>${p.counts.ready} ready</span><span>${p.counts.invalid} need correction</span><span>${p.counts.duplicate} duplicates</span><span>${p.counts.published} already published</span></div>
    ${p.warnings.length?`<div class="feedback">${p.warnings.map(w=>escape(w)).join('<br>')}</div><br>`:''}
    <form id="event-publish-form" data-id="${p.id}" class="form"><div class="panel table-wrap"><table class="opportunity-preview-table"><thead><tr><th>Select</th><th>Opportunity</th><th>Schedule</th><th>Checks</th></tr></thead><tbody>${p.rows.map(row=>`<tr><td><input type="checkbox" name="rowNumber" value="${row.rowNumber}" aria-label="Publish CSV row ${row.rowNumber}" ${row.canPublish?'checked':'disabled'}></td><td><small>CSV row ${row.rowNumber}</small><strong>${escape(row.event.title || 'Missing title')}</strong><p>${escape(row.event.whyUseful)}</p>${row.event.sourceUrl?`<a href="${escape(row.event.sourceUrl)}" target="_blank" rel="noopener noreferrer">Open source ↗</a>`:''}</td><td>${escape(row.event.startDate || 'Missing date')}<br>${escape(eventTime(row.event.startTime))}</td><td><span class="pill ${row.status==='invalid'?'needs_revision':'approved'}">${labels[row.status]}</span>${row.errors.map(error=>`<p class="import-error">${escape(error)}</p>`).join('')}${row.warnings.map(w=>`<p class="hint">${escape(w)}</p>`).join('')}</td></tr>`).join('')}</tbody></table></div>
    <p class="hint">Correct invalid rows in the CSV and upload it again. Exact repeats are skipped; existing events are not overwritten in this draft.</p>
    <label class="check-label opportunity-confirm"><input type="checkbox" name="reviewConfirmed" required>I have reviewed the selected records and their sources and approve their publication.</label>
    <p class="form-error" role="alert"></p><div class="opportunity-actions"><button type="button" class="btn secondary" data-action="event-import">Upload another CSV</button><button class="btn" type="submit" ${p.counts.ready?'':'disabled'}>Publish selected opportunities</button></div></form>`;
}
function showModal(title,subtitle,body) {
  modal.innerHTML=`<div class="modal-head"><div><h2 id="modal-title">${escape(title)}</h2><p>${escape(subtitle)}</p></div><button class="close" data-action="close" aria-label="Close dialog">×</button></div><div class="modal-body">${body}</div>`;
  modal.showModal();
}
function evidence(s) {
  return `<div class="evidence"><strong>Evidence · Version ${s.version}</strong>${s.notes?`<p>${escape(s.notes)}</p>`:''}${s.evidenceUrl?`<a href="${escape(s.evidenceUrl)}" target="_blank" rel="noopener noreferrer">Open evidence link ↗</a>`:''}${s.file?`<a href="${escape(s.file.url)}">Download ${escape(s.file.name)} (${Math.ceil(s.file.size/1024)} KB) ↓</a>`:''}<small>Submitted ${date(s.createdAt)}</small></div>`;
}
function submitDialog(id) {
  const a=state.activities.find(a => a.id===id);
  showModal(a.latestSubmission?'Submit a revision':'Submit evidence',a.title,`${a.latestSubmission?.feedback?`<div class="feedback">${escape(a.latestSubmission.feedback)}</div><br>`:''}<form id="evidence-form" data-id="${id}" class="form"><label>Written evidence<textarea name="notes" maxlength="5000" placeholder="Explain what you did, what you learned, and how your evidence supports it."></textarea><small>At least 20 characters if you don’t attach a file or link.</small></label><label>Evidence link <small>(optional)</small><input name="evidenceUrl" type="url" maxlength="2048" placeholder="https://..."></label><label>Evidence file <small>(optional)</small><input name="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.txt"><small>PDF, PNG, JPEG, or text · 5 MB maximum. Never include passwords or recovery codes.</small></label><p class="form-error" role="alert"></p><div class="modal-actions"><button class="btn secondary" type="button" data-action="close">Cancel</button><button class="btn" type="submit">Submit for review</button></div></form>`);
}
function reviewDialog(id) {
  const s=state.submissions.find(s => s.id===id);
  showModal('Review evidence',`${s.studentName} · ${s.activityTitle}`,`${evidence(s)}<form id="review-form" data-id="${id}" class="form"><label>Decision<select name="decision"><option value="approved">Approve and award points</option><option value="needs_revision">Request a revision</option></select></label><label id="points-label">Points to award<input name="awardedPoints" type="number" min="2" max="10" step="1" value="${s.defaultPoints}" required><small>Default: ${s.defaultPoints}. You can adjust this award based on the evidence.</small></label><label>Feedback<textarea name="feedback" required maxlength="5000" placeholder="Explain the decision and describe any changes needed."></textarea></label><p class="form-error" role="alert"></p><div class="modal-actions"><button class="btn secondary" type="button" data-action="close">Cancel</button><button class="btn" type="submit">Save decision</button></div></form>`);
}
function historyDialog(id) {
  const a=state.activities.find(a => a.id===id);
  const versions=state.submissions.filter(s => s.activityId===id).sort((a,b) => b.version-a.version);
  showModal('Submission history',a.title,`<div class="timeline">${versions.map(s => `<section><h3>Version ${s.version} · ${statusLabel(s.status)}</h3>${evidence(s)}${s.review?`<div class="feedback"><strong>${escape(s.review.reviewerName)}</strong> · ${date(s.review.createdAt)}<br>${escape(s.review.feedback)}${s.review.awardedPoints!==null?`<br><strong>${s.review.awardedPoints} points awarded</strong>`:''}</div>`:'<small>Your instructor has not reviewed this version yet.</small>'}</section>`).join('')}</div>`);
}
function activityDialog(id) {
  const a=state.activities.find(a => a.id===id);
  showModal(a?'Edit activity':'Create an activity','Make the requirements clear enough for a student to complete independently.',`<form id="activity-form" data-id="${id||''}" class="form"><label>Activity title<input name="title" required minlength="3" maxlength="120" value="${escape(a?.title)}"></label><label>Instructions<textarea name="instructions" required minlength="10" maxlength="5000">${escape(a?.instructions)}</textarea></label><label>Default points<input name="defaultPoints" type="number" required min="2" max="10" step="1" value="${a?.defaultPoints??5}"></label>${a?`<label class="check-label"><input name="active" type="checkbox" ${a.active?'checked':''}>Active (accept new submissions)</label><p class="hint">Archiving keeps all existing evidence and points. Uncheck Active to archive.</p>`:''}<p class="form-error" role="alert"></p><div class="modal-actions"><button class="btn secondary" type="button" data-action="close">Cancel</button><button class="btn" type="submit">Save activity</button></div></form>`);
}
async function login(email,password) {
  const result=await api('/auth/login',{ method:'POST',body:JSON.stringify({email,password}) });
  state.user=result.user; state.csrfToken=result.csrfToken; state.page='overview'; state.eventPreview=null; await load();
}
document.addEventListener('click',async event => {
  const target=event.target.closest('[data-action]'); if (!target) return;
  const {action,id}=target.dataset;
  try {
    if (action==='close') modal.close();
    else if (action==='nav') { state.page=id; await load(); }
    else if (action==='refresh') { await load(); toast('Progress is up to date.'); }
    else if (action==='logout') { await api('/auth/logout',{method:'POST'}); state.user=null; state.csrfToken=null; state.eventPreview=null; state.eventImports=[]; renderLogin(); }
    else if (action==='event-import') eventImportDialog();
    else if (action==='event-back') {state.eventPreview=null;await load();}
    else if (action==='event-resume') {state.eventPreview=await api(`/events/imports/${id}`);render();}
    else if (action==='event-filter') {state.eventFilter=id;render();}
    else if (action==='demo-login') { target.disabled=true; const a=state.accounts[Number(id)]; await login(a.email,a.password); }
    else if (action==='submit') submitDialog(id);
    else if (action==='review') reviewDialog(id);
    else if (action==='history') historyDialog(id);
    else if (action==='create' || action==='edit') activityDialog(id);
    else if (action==='record') { const s=state.submissions.find(s => s.id===id); showModal('Review record',`${s.studentName} · ${s.activityTitle}`,`${evidence(s)}<div class="feedback">${escape(s.review.feedback)}<br><strong>${s.review.awardedPoints===null?'Revision requested':`${s.review.awardedPoints} points awarded`}</strong></div>`); }
  } catch(error) { toast(error.message,true); }
  finally { if (target.isConnected) target.disabled=false; }
});
document.addEventListener('change',event => {
  if (event.target.name==='decision') {
    const approved=event.target.value==='approved';
    document.querySelector('#points-label').hidden=!approved;
    const field=modal.querySelector('[name=awardedPoints]'); field.required=approved; field.disabled=!approved;
  }
});
document.addEventListener('submit',async event => {
  const form=event.target; if (!['login-form','evidence-form','review-form','activity-form','event-import-form','event-publish-form','event-search-form'].includes(form.id)) return;
  event.preventDefault(); const submit=form.querySelector('[type=submit]'); submit.disabled=true;
  form.querySelector('.form-error').textContent='';
  const data=new FormData(form), id=form.dataset.id;
  try {
    if (form.id==='login-form') { await login(data.get('email'),data.get('password')); return; }
    if (form.id==='event-search-form') {state.eventSearch=String(data.get('query')||'');state.eventType=String(data.get('type')||'all');render();return;}
    if (form.id==='event-import-form') {
      const file=data.get('file'); if(!file?.size) throw new Error('Choose a CSV file.');
      if(file.size>1024*1024) throw new Error('Event CSV files must be 1 MB or smaller.');
      state.eventPreview=await api('/events/import/preview',{method:'POST',body:data});
      state.page='opportunities';modal.close();await load();return;
    }
    if (form.id==='event-publish-form') {
      const result=await api('/events/import/confirm',{method:'POST',body:JSON.stringify({importId:id,rowNumbers:data.getAll('rowNumber').map(Number),reviewConfirmed:data.has('reviewConfirmed')})});
      state.eventPreview=null;await load();toast(`${result.published} published; ${result.skipped} already present or skipped.`);return;
    }
    if (form.id==='evidence-form') {
      data.set('activityId',id); if (!data.get('file').size) data.delete('file');
      await api('/submissions',{method:'POST',body:data}); toast('Evidence submitted. Your instructor can now review it.');
    }
    if (form.id==='review-form') {
      await api(`/submissions/${id}/review`,{method:'POST',body:JSON.stringify({decision:data.get('decision'),feedback:data.get('feedback'),awardedPoints:data.get('awardedPoints')})}); toast('Decision saved. Progress and points are updated.');
    }
    if (form.id==='activity-form') {
      await api(`/activities${id?`/${id}`:''}`,{method:id?'PATCH':'POST',body:JSON.stringify({title:data.get('title'),instructions:data.get('instructions'),defaultPoints:data.get('defaultPoints'),active:id?data.has('active'):true})}); toast('Activity saved.');
    }
    modal.close(); await load();
  } catch(error) { form.querySelector('.form-error').textContent=error.message; }
  finally { submit.disabled=false; }
});
try {
  try { state.accounts=await api('/demo/accounts'); } catch { /* Normal installations have no demo accounts. */ }
  try { const session=await api('/auth/me'); state.user=session.user; state.csrfToken=session.csrfToken; } catch { /* Sign-in screen. */ }
  if (state.user) await load(); else renderLogin();
} catch(error) { root.innerHTML='<p class="loading">CyberSpace could not load. Check that the server and database are running, then refresh.</p>'; toast(error.message,true); }
