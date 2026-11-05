import { setupCareer } from './career.js';

const root = document.querySelector('#root');
const modal = document.querySelector('#modal');
const toastBox = document.querySelector('#toast');
const state = {
  user: null, csrfToken: null, accounts: [], page: 'overview',
  activities: [], submissions: [], board: [], report: [], progress: null,
  events: [], eventsToday: '', eventImports: [], eventPreview: null,
  eventFilter: 'upcoming', eventType: 'all', eventSearch: '',
};

// ---------- Helpers shared with career.js ----------

const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const date = value => new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const statusLabel = status => ({ submitted: 'Waiting for review', needs_revision: 'Needs changes', approved: 'Approved' }[status] || 'Not started');
const badge = status => `<span class="chip ${escape(status || '')}">${statusLabel(status)}</span>`;
const button = (label, action, id = '', secondary = true) =>
  `<button class="btn ${secondary ? 'secondary' : ''} small" data-action="${action}" data-id="${escape(id)}">${label}</button>`;
const pageHead = (title, subtitle = '', actions = '') =>
  `<div class="page-head"><div><h1>${title}</h1>${subtitle ? `<p>${subtitle}</p>` : ''}</div>${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;

let toastTimer;
const career = setupCareer({ state, api, escape, button, badge, pageHead, date, toast, showModal, render, modal });

function toast(message, error = false) {
  clearTimeout(toastTimer);
  toastBox.textContent = message;
  toastBox.className = `visible ${error ? 'error' : ''}`;
  toastTimer = setTimeout(() => { toastBox.className = ''; }, 4500);
}

async function api(url, options = {}) {
  const headers = { ...options.headers };
  if (options.body && !(options.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  if (options.method && options.method !== 'GET' && state.csrfToken) headers['X-CSRF-Token'] = state.csrfToken;
  const response = await fetch(`/api${url}`, { ...options, headers, credentials: 'same-origin' });
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 && state.user) { state.user = null; renderLogin(); }
    throw new Error(result.error || 'Request failed.');
  }
  return result;
}

async function load() {
  [state.activities, state.submissions, state.board] = await Promise.all([api('/activities'), api('/submissions'), api('/leaderboard')]);
  if (state.user.role === 'student') state.progress = await api('/progress');
  else state.report = await api('/cohort/report');
  const feed = await api('/events');
  state.events = feed.events;
  state.eventsToday = feed.today;
  state.eventImports = state.user.role === 'instructor' ? await api('/events/imports') : [];
  await career.load();
  render();
}

// ---------- Sign in ----------

function renderLogin() {
  const demo = state.accounts.length ? `<div class="demo">
      <h3>Try the demo</h3>
      ${state.accounts.map((a, i) => `<button class="demo-button" data-action="demo-login" data-id="${i}">
        <span>${escape(a.name)} <small>${a.role === 'instructor' ? 'Instructor' : 'Student'}</small></span><span aria-hidden="true">Sign in</span></button>`).join('')}
      <p class="hint">Demo accounts use made-up data saved on this computer.</p></div>` : '';
  root.innerHTML = `<main class="login">
    <section class="login-intro">
      <a class="brand" href="/">Cyber<span>Space</span></a>
      <div>
        <h1>Track the work that gets you hired.</h1>
        <p>For University of Arizona cybersecurity students. Log your career activities, close your skill gaps, and build a portfolio employers can read.</p>
        <ul><li>Earn points for certifications, events, internships, and CTFs</li><li>See which skills your target job needs</li><li>Find workshops, fairs, and deadlines in one place</li></ul>
      </div>
      <footer>University of Arizona cybersecurity capstone, Fall 2026</footer>
    </section>
    <section class="login-side"><div class="login-box">
      <h2>Sign in</h2>
      <p>Use the email your instructor set up for you.</p>
      <form id="login-form" class="form">
        <label>Email<input name="email" type="email" autocomplete="username" required placeholder="netid@arizona.edu"></label>
        <label>Password<input name="password" type="password" autocomplete="current-password" required></label>
        <p class="form-error" role="alert"></p>
        <button class="btn" type="submit">Sign in</button>
      </form>
      ${demo}
    </div></section></main>`;
}

// ---------- Layout ----------

function nav() {
  return state.user.role === 'instructor'
    ? [['overview', 'Review'], ['activities', 'Activities'], ['students', 'Students'], ['opportunities', 'Opportunities'], ['leaderboard', 'Leaderboard']]
    : [['overview', 'Home'], ['opportunities', 'Opportunities'], ['skills', 'Skills gap'], ['portfolio', 'Portfolio'], ['leaderboard', 'Leaderboard']];
}

function render() {
  const instructor = state.user.role === 'instructor';
  const pages = instructor
    ? { overview: renderQueue, activities: renderManage, students: career.renderStudents, opportunities: renderOpportunities, leaderboard: renderLeaderboard }
    : { overview: renderStudent, opportunities: renderOpportunities, skills: career.renderSkillsGap, portfolio: career.renderPortfolio, leaderboard: renderLeaderboard };
  if (!pages[state.page]) state.page = 'overview';
  const body = pages[state.page]();
  root.innerHTML = `<header class="topbar"><div class="topbar-inner">
      <a class="brand" href="/">Cyber<span>Space</span></a>
      <nav class="nav" aria-label="Main">${nav().map(([page, label]) => `<button class="nav-btn ${state.page === page ? 'active' : ''}" data-action="nav" data-id="${page}" ${state.page === page ? 'aria-current="page"' : ''}>${label}</button>`).join('')}</nav>
      <div class="who">${state.accounts.length ? '<span class="demo-tag">Demo</span>' : ''}
        <span>${escape(state.user.name)}<small>${instructor ? 'Instructor' : 'Student'}</small></span>
        <button class="btn quiet small" data-action="logout">Sign out</button></div>
    </div></header>
    <main class="page">${body}</main>`;
}

// ---------- Student: home ----------

function activityRow(a) {
  const s = a.latestSubmission;
  const canSubmit = a.active && (!s || s.status === 'needs_revision');
  const points = a.awardedPoints !== null ? `${a.awardedPoints} pts earned` : `${a.defaultPoints} pts`;
  return `<li class="row-main">
      <div><h3>${escape(a.title)}</h3><p>${escape(a.instructions)}</p>
        ${s?.status === 'needs_revision' && s.feedback ? `<div class="feedback"><strong>What to change:</strong> ${escape(s.feedback)}</div>` : ''}</div>
      <div class="row-side">${!a.active ? '<span class="chip plain">Archived</span>' : s ? badge(s.status) : ''}<span class="points">${points}</span></div>
      <div class="actions" style="grid-column:1/-1">${canSubmit ? button(s ? 'Resubmit evidence' : 'Submit evidence', 'submit', a.id, false) : ''}${s ? button('See history', 'history', a.id) : ''}</div>
    </li>`;
}

// One short sentence about the most important thing for the student right now.
function homeStatus() {
  const sent = state.activities.filter(a => a.latestSubmission);
  const fixes = state.activities.filter(a => a.active && a.latestSubmission?.status === 'needs_revision');
  const waiting = sent.filter(a => a.latestSubmission.status === 'submitted');
  const open = state.activities.filter(a => a.active && a.latestSubmission?.status !== 'approved');
  const soon = new Date(`${state.eventsToday}T12:00:00Z`);
  soon.setUTCDate(soon.getUTCDate() + 14);
  const next = state.events.find(e => e.endDate >= state.eventsToday && e.startDate <= soon.toISOString().slice(0, 10));
  if (fixes.length === 1) {
    const reviewer = state.submissions.find(s => s.id === fixes[0].latestSubmission.id)?.review?.reviewerName ?? 'Your instructor';
    return `${escape(reviewer)} asked for changes on ${escape(fixes[0].title)}.`;
  }
  if (fixes.length > 1) return `Your instructor asked for changes on ${fixes.length} activities.`;
  if (waiting.length === 1) return `${escape(waiting[0].title)} is waiting for review.`;
  if (waiting.length > 1) return `${waiting.length} activities are waiting for review.`;
  if (next) {
    const [, month, day] = next.startDate.split('-');
    return `Next event: ${escape(cleanTitle(next))} on ${MONTHS[Number(month) - 1]} ${Number(day)}.`;
  }
  if (!sent.length) return 'Pick an activity below and send your evidence.';
  if (open.length) return `${open.length} ${open.length === 1 ? 'activity' : 'activities'} left to do.`;
  return 'All your activities are approved.';
}

function renderStudent() {
  const p = state.progress;
  const first = escape(state.user.name.split(' ')[0]);
  const open = state.activities.filter(a => a.active && a.latestSubmission?.status !== 'approved');
  const done = state.activities.filter(a => a.latestSubmission?.status === 'approved' || (!a.active && a.latestSubmission));
  return `${pageHead(`Hi, ${first}`, homeStatus())}
    ${career.readinessBand(p.totalPoints)}
    <div class="split">
      <section>
        <div class="section-head"><h2>To do</h2><span>${open.length} open</span></div>
        <ul class="panel rows">${open.map(activityRow).join('') || '<li class="empty">Nothing left to do. Your instructor will add more activities.</li>'}</ul>
        ${done.length ? `<div class="section-head" style="margin-top:28px"><h2>Done</h2><span>${p.approved} approved</span></div><ul class="panel rows">${done.map(activityRow).join('')}</ul>` : ''}
      </section>
      <aside class="stack">
        <div class="panel"><div class="panel-head"><h3>Your activity</h3></div><ul class="rows">
          <li class="row-main"><span>Approved</span><span class="points">${p.approved}</span></li>
          <li class="row-main"><span>Waiting for review</span><span class="points">${p.pending}</span></li>
          <li class="row-main"><span>Needs changes</span><span class="points">${p.needsRevision}</span></li>
          <li class="row-main"><span>Completion</span><span class="points">${p.completionRate}%</span></li></ul></div>
        ${renderComingUp()}
      </aside>
    </div>`;
}

function renderLeaderboard() {
  return `${pageHead('Leaderboard', 'Everyone in your cohort, ranked by points from approved activities. Students appear by alias. Ties share a rank.')}
    <div class="panel table-wrap"><table><thead><tr><th>Rank</th><th>Alias</th><th class="num">Activities</th><th class="num">Points</th></tr></thead><tbody>
    ${state.board.map(r => `<tr class="${r.isYou ? 'you' : ''}"><td class="rank">${r.rank}</td><td><strong>${escape(r.alias)}</strong>${r.isYou ? ' <span class="chip good">You</span>' : ''}</td><td class="num">${r.completed}</td><td class="num"><span class="points">${r.points}</span></td></tr>`).join('')}
    </tbody></table>${state.board.length ? '' : '<p class="empty">No students yet.</p>'}</div>`;
}

// ---------- Instructor: review and activities ----------

function renderQueue() {
  const pending = state.submissions.filter(s => s.isLatest && s.status === 'submitted');
  const reviewed = state.submissions.filter(s => s.review);
  return `${pageHead('Review', pending.length ? `${pending.length} ${pending.length === 1 ? 'submission is' : 'submissions are'} waiting for you.` : 'Nothing is waiting for review.')}
    <section><div class="section-head"><h2>Waiting</h2><span>Newest first</span></div>
      <ul class="panel rows">${pending.map(s => `<li class="row-main">
        <div><h3>${escape(s.studentName)}</h3><p>${escape(s.activityTitle)}, version ${s.version}, sent ${date(s.createdAt)}</p></div>
        <div class="row-side"><span class="points">${s.defaultPoints} pts</span>${button('Review', 'review', s.id, false)}</div></li>`).join('') || '<li class="empty">New submissions will show up here.</li>'}</ul></section>
    <section><div class="section-head"><h2>Reviewed</h2><span>${reviewed.length} total</span></div>
      <div class="panel table-wrap"><table><thead><tr><th>Student</th><th>Activity</th><th>Decision</th><th class="num">Points</th><th></th></tr></thead><tbody>
      ${reviewed.map(s => `<tr><td><strong>${escape(s.studentName)}</strong></td><td>${escape(s.activityTitle)}<small>Version ${s.version}</small></td><td>${badge(s.status)}</td><td class="num">${s.review.awardedPoints ?? '–'}</td><td class="num">${button('Open', 'record', s.id)}</td></tr>`).join('')}
      </tbody></table>${reviewed.length ? '' : '<p class="empty">Reviews you finish will be listed here.</p>'}</div></section>`;
}

function renderManage() {
  return `${pageHead('Activities', 'What students can submit evidence for. Each one is worth 2 to 10 points. Editing an activity does not change points already awarded.', button('New activity', 'create', '', false))}
    <ul class="panel rows">${state.activities.map(a => `<li class="row-main">
      <div><h3>${escape(a.title)}</h3><p>${escape(a.instructions)}</p></div>
      <div class="row-side"><span class="chip ${a.active ? 'good' : 'plain'}">${a.active ? 'Open' : 'Archived'}</span><span class="points">${a.defaultPoints} pts</span>${button('Edit', 'edit', a.id)}</div></li>`).join('') || '<li class="empty">No activities yet. Create one so students can start.</li>'}</ul>`;
}

// ---------- Opportunities ----------

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function eventDate(value) {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}T12:00:00Z`));
}
function eventTime(value) {
  if (!value) return 'Time not set yet';
  const [hour, minute] = value.split(':');
  const h = Number(hour);
  return `${h % 12 || 12}:${minute} ${h >= 12 ? 'PM' : 'AM'}`;
}
function eventSchedule(e) {
  const days = e.endDate !== e.startDate ? `${eventDate(e.startDate)} to ${eventDate(e.endDate)}` : eventDate(e.startDate);
  const time = e.startTime ? `${eventTime(e.startTime)}${e.endTime ? ` to ${eventTime(e.endTime)}` : ''} Arizona time` : eventTime(null);
  return `${days}, ${time}`;
}
const eventTypeLabel = value => ({ event: 'Event', deadline: 'Deadline', reminder: 'Reminder' })[value] || value;
const isExample = e => e.isDemo || e.title.startsWith('Demo:');
const cleanTitle = e => e.title.replace(/^Demo:\s*/, '');

function dateBlock(value) {
  const [, month, day] = value.split('-');
  return `<div class="date-block" aria-hidden="true"><b>${MONTHS[Number(month) - 1]}</b><span>${Number(day)}</span></div>`;
}

function renderComingUp() {
  const upcoming = state.events.filter(e => e.endDate >= state.eventsToday).slice(0, 3);
  return `<div class="panel"><div class="panel-head"><h3>Coming up</h3></div>
    <ul class="rows">${upcoming.map(e => `<li class="event" style="grid-template-columns:56px 1fr">${dateBlock(e.startDate)}
      <div><strong>${escape(cleanTitle(e))}</strong><small style="display:block">${eventTypeLabel(e.itemType)}${e.startTime ? `, ${eventTime(e.startTime)}` : ''}</small></div></li>`).join('') || '<li class="empty">No upcoming events yet.</li>'}</ul>
    <div class="panel-pad" style="border-top:1px solid var(--line)">${button('All opportunities', 'nav', 'opportunities')}</div></div>`;
}

function eventRow(e) {
  const past = e.endDate < state.eventsToday;
  const meta = [eventTypeLabel(e.itemType), eventSchedule(e), e.organizer, [e.format, e.location].filter(Boolean).join(', '), e.cost].filter(Boolean);
  return `<li class="event ${past ? 'past' : ''}">${dateBlock(e.startDate)}
    <div><h3>${escape(cleanTitle(e))} ${isExample(e) ? '<span class="chip plain">Example</span>' : ''}</h3>
      <div class="event-meta">${meta.map(m => `<span>${escape(m)}</span>`).join('')}</div>
      <p class="event-why">${escape(e.whyUseful)}</p>
      <div class="event-links"><a class="btn secondary small" href="${escape(e.sourceUrl)}" target="_blank" rel="noopener noreferrer">Event page</a>${e.registrationUrl ? `<a class="btn small" href="${escape(e.registrationUrl)}" target="_blank" rel="noopener noreferrer">Register</a>` : ''}</div>
      ${e.description ? `<details class="more"><summary>Details</summary><p>${escape(e.description)}</p></details>` : ''}</div>
    ${career.opportunityMarks(e)}</li>`;
}

function renderOpportunities() {
  const instructor = state.user.role === 'instructor';
  if (instructor && state.eventPreview) return renderOpportunityPreview();
  const query = state.eventSearch.trim().toLowerCase();
  const events = state.events.filter(e => {
    if (state.eventFilter === 'upcoming' && e.endDate < state.eventsToday) return false;
    if (state.eventFilter === 'past' && e.endDate >= state.eventsToday) return false;
    if (state.eventType !== 'all' && e.itemType !== state.eventType) return false;
    return !query || [e.title, e.organizer, e.tags, e.description, e.whyUseful, e.location].some(v => v.toLowerCase().includes(query));
  });
  const actions = instructor ? `<a class="btn secondary" href="/api/events/sample.csv">Download sample CSV</a>${button('Import from CSV', 'event-import', '', false)}` : '';
  const hasExamples = state.events.some(isExample);
  return `${pageHead('Opportunities', instructor ? 'Events you publish here show up for every student in your cohort.' : 'Workshops, career fairs, competitions, and deadlines. Times are Arizona time.', actions)}
    ${hasExamples ? '<p class="note">Events marked Example are made-up demo data. Always check the event page for current details.</p>' : ''}
    <form id="event-search-form" class="filters" role="search">
      <label>Search<input id="event-query" name="query" value="${escape(state.eventSearch)}" placeholder="Title, topic, or organizer"></label>
      <label style="flex:0 1 180px">Type<select name="type">${[['all', 'All types'], ['event', 'Events'], ['deadline', 'Deadlines'], ['reminder', 'Reminders']].map(([v, l]) => `<option value="${v}" ${state.eventType === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="seg" role="group" aria-label="When">${[['upcoming', 'Upcoming'], ['past', 'Past'], ['all', 'All']].map(([v, l]) => `<button type="button" data-action="event-filter" data-id="${v}" aria-pressed="${state.eventFilter === v}">${l}</button>`).join('')}</div>
      <p class="form-error" role="alert"></p>
    </form>
    <ul class="panel rows">${events.map(eventRow).join('') || '<li class="empty">No events match. Try All, or clear the search.</li>'}</ul>
    ${instructor ? `<details class="panel"><summary class="panel-head" style="border:0"><strong>Past CSV uploads (${state.eventImports.length})</strong></summary>${state.eventImports.length ? `<div class="table-wrap"><table><thead><tr><th>File</th><th>Uploaded</th><th class="num">Rows</th><th></th></tr></thead><tbody>${state.eventImports.map(i => `<tr><td>${escape(i.filename)}</td><td>${date(i.createdAt)}</td><td class="num">${i.total}</td><td class="num">${button('Open', 'event-resume', i.id)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">Uploads you preview will be listed here.</p>'}</details>` : ''}`;
}

function eventImportDialog() {
  showModal('Import events from CSV', 'Each row in the file becomes one event. Nothing is published until you check the preview.', `<form id="event-import-form" class="form">
    <label>CSV file<input type="file" name="file" accept=".csv,text/csv" required><small>Up to 1 MB and 200 rows. Dates as YYYY-MM-DD. Times in Arizona time.</small></label>
    <p class="hint">Required columns: title, start_date, why_useful, and source_url or registration_url. <a href="/api/events/sample.csv">Download a sample file</a> to see every column.</p>
    <p class="form-error" role="alert"></p>
    <div class="modal-actions"><button class="btn secondary" type="button" data-action="close">Cancel</button><button class="btn" type="submit">Preview</button></div></form>`);
}

function renderOpportunityPreview() {
  const p = state.eventPreview;
  const labels = { ready: 'Ready', invalid: 'Needs fixing', duplicate: 'Already listed', published: 'Published' };
  const chipClass = { ready: 'good', invalid: 'needs_revision', duplicate: 'plain', published: 'approved' };
  return `${pageHead('Check the preview', `${escape(p.filename)}: ${p.counts.total} rows, ${p.counts.ready} ready, ${p.counts.invalid} need fixing, ${p.counts.duplicate} already listed.`, button('Back to opportunities', 'event-back'))}
    <p class="note">The app checks the file's format, not whether an event is real. Open each event page before you publish.</p>
    ${p.warnings.length ? `<div class="feedback">${p.warnings.map(w => escape(w)).join('<br>')}</div>` : ''}
    <form id="event-publish-form" data-id="${p.id}" class="form">
      <div class="panel table-wrap"><table><thead><tr><th>Publish</th><th>Event</th><th>When</th><th>Status</th></tr></thead><tbody>
      ${p.rows.map(row => `<tr><td><input type="checkbox" name="rowNumber" value="${row.rowNumber}" aria-label="Publish row ${row.rowNumber}" ${row.canPublish ? 'checked' : 'disabled'}></td>
        <td><small>Row ${row.rowNumber}</small><strong>${escape(row.event.title || 'Missing title')}</strong><small>${escape(row.event.whyUseful)}</small>${row.event.sourceUrl ? `<a href="${escape(row.event.sourceUrl)}" target="_blank" rel="noopener noreferrer">Event page</a>` : ''}</td>
        <td>${escape(row.event.startDate || 'Missing date')}<small>${escape(eventTime(row.event.startTime))}</small></td>
        <td><span class="chip ${chipClass[row.status]}">${labels[row.status]}</span>${row.errors.map(e => `<small style="color:var(--red)">${escape(e)}</small>`).join('')}${row.warnings.map(w => `<small>${escape(w)}</small>`).join('')}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="hint">To fix a row, edit the CSV and upload it again. Rows already listed are skipped, never overwritten.</p>
      <label class="check"><input type="checkbox" name="reviewConfirmed" required>I checked the selected events and their pages.</label>
      <p class="form-error" role="alert"></p>
      <div class="actions"><button type="button" class="btn secondary" data-action="event-import">Upload a different file</button><button class="btn" type="submit" ${p.counts.ready ? '' : 'disabled'}>Publish selected</button></div>
    </form>`;
}

// ---------- Dialogs ----------

function showModal(title, subtitle, body) {
  modal.innerHTML = `<div class="modal-head"><div><h2 id="modal-title">${escape(title)}</h2>${subtitle ? `<p>${escape(subtitle)}</p>` : ''}</div><button class="close" data-action="close" aria-label="Close">×</button></div><div class="modal-body">${body}</div>`;
  modal.showModal();
}

function evidence(s) {
  return `<div class="evidence"><strong>Version ${s.version}, sent ${date(s.createdAt)}</strong>
    ${s.notes ? `<p>${escape(s.notes)}</p>` : ''}
    ${s.evidenceUrl ? `<a href="${escape(s.evidenceUrl)}" target="_blank" rel="noopener noreferrer">Open link</a>` : ''}
    ${s.file ? `<a href="${escape(s.file.url)}">Download ${escape(s.file.name)} (${Math.ceil(s.file.size / 1024)} KB)</a>` : ''}</div>`;
}

function submitDialog(id) {
  const a = state.activities.find(x => x.id === id);
  showModal(a.latestSubmission ? 'Resubmit evidence' : 'Submit evidence', a.title, `
    ${a.latestSubmission?.feedback ? `<div class="feedback"><strong>Your instructor said:</strong> ${escape(a.latestSubmission.feedback)}</div>` : ''}
    <form id="evidence-form" data-id="${id}" class="form">
      <label>What you did<textarea name="notes" maxlength="5000" placeholder="Describe what you did and what you learned."></textarea><small>Write at least 20 characters, or add a link or file below.</small></label>
      <label>Link <small>Optional. A certificate, badge, or write-up.</small><input name="evidenceUrl" type="url" maxlength="2048" placeholder="https://"></label>
      <label>File <small>Optional. PDF, PNG, JPEG, or text, up to 5 MB. Never upload passwords.</small><input name="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.txt"></label>
      <p class="form-error" role="alert"></p>
      <div class="modal-actions"><button class="btn secondary" type="button" data-action="close">Cancel</button><button class="btn" type="submit">Send for review</button></div>
    </form>`);
}

function reviewDialog(id) {
  const s = state.submissions.find(x => x.id === id);
  showModal('Review', `${s.studentName}, ${s.activityTitle}`, `${evidence(s)}
    <form id="review-form" data-id="${id}" class="form">
      <label>Decision<select name="decision"><option value="approved">Approve and give points</option><option value="needs_revision">Ask for changes</option></select></label>
      <label id="points-label">Points<input name="awardedPoints" type="number" min="2" max="10" step="1" value="${s.defaultPoints}" required><small>This activity is usually worth ${s.defaultPoints}. You can give 2 to 10.</small></label>
      <label>Feedback for the student<textarea name="feedback" required maxlength="5000" placeholder="What was good, and what to change if anything."></textarea></label>
      <p class="form-error" role="alert"></p>
      <div class="modal-actions"><button class="btn secondary" type="button" data-action="close">Cancel</button><button class="btn" type="submit">Save review</button></div>
    </form>`);
}

function historyDialog(id) {
  const a = state.activities.find(x => x.id === id);
  const versions = state.submissions.filter(s => s.activityId === id).sort((x, y) => y.version - x.version);
  showModal('History', a.title, `<div class="history">${versions.map(s => `<section>
      <div class="actions"><h3>Version ${s.version}</h3>${badge(s.status)}</div>${evidence(s)}
      ${s.review ? `<div class="feedback"><strong>${escape(s.review.reviewerName)}, ${date(s.review.createdAt)}:</strong> ${escape(s.review.feedback)}${s.review.awardedPoints !== null ? ` <strong>${s.review.awardedPoints} points.</strong>` : ''}</div>` : '<p class="hint">Not reviewed yet.</p>'}
    </section>`).join('')}</div>`);
}

function activityDialog(id) {
  const a = state.activities.find(x => x.id === id);
  showModal(a ? 'Edit activity' : 'New activity', 'Write instructions a student can follow without asking you.', `<form id="activity-form" data-id="${id || ''}" class="form">
    <label>Title<input name="title" required minlength="3" maxlength="120" value="${escape(a?.title)}"></label>
    <label>Instructions<textarea name="instructions" required minlength="10" maxlength="5000">${escape(a?.instructions)}</textarea></label>
    <label>Points<input name="defaultPoints" type="number" required min="2" max="10" step="1" value="${a?.defaultPoints ?? 5}"><small>2 to 10. You can adjust it per student when you review.</small></label>
    ${a ? `<label class="check"><input name="active" type="checkbox" ${a.active ? 'checked' : ''}>Open for new submissions</label><p class="hint">Unchecking this archives the activity. Past evidence and points are kept.</p>` : ''}
    <p class="form-error" role="alert"></p>
    <div class="modal-actions"><button class="btn secondary" type="button" data-action="close">Cancel</button><button class="btn" type="submit">Save activity</button></div>
  </form>`);
}

async function login(email, password) {
  const result = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
  state.user = result.user;
  state.csrfToken = result.csrfToken;
  state.page = 'overview';
  state.eventPreview = null;
  await load();
}

// ---------- Events ----------

document.addEventListener('click', async event => {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const { action, id } = target.dataset;
  try {
    if (action === 'close') modal.close();
    else if (action === 'nav') { state.page = id; await load(); window.scrollTo(0, 0); }
    else if (action === 'logout') { await api('/auth/logout', { method: 'POST' }); state.user = null; state.csrfToken = null; state.eventPreview = null; state.eventImports = []; renderLogin(); }
    else if (action === 'event-import') eventImportDialog();
    else if (action === 'event-back') { state.eventPreview = null; await load(); }
    else if (action === 'event-resume') { state.eventPreview = await api(`/events/imports/${id}`); render(); }
    else if (action === 'event-filter') { state.eventFilter = id; render(); }
    else if (action === 'demo-login') { target.disabled = true; const a = state.accounts[Number(id)]; await login(a.email, a.password); }
    else if (action === 'submit') submitDialog(id);
    else if (action === 'review') reviewDialog(id);
    else if (action === 'history') historyDialog(id);
    else if (action === 'create' || action === 'edit') activityDialog(id);
    else if (action === 'record') {
      const s = state.submissions.find(x => x.id === id);
      showModal('Review', `${s.studentName}, ${s.activityTitle}`, `${evidence(s)}<div class="feedback">${escape(s.review.feedback)} <strong>${s.review.awardedPoints === null ? 'Changes requested.' : `${s.review.awardedPoints} points given.`}</strong></div>`);
    }
  } catch (error) { toast(error.message, true); }
  finally { if (target.isConnected) target.disabled = false; }
});

document.addEventListener('change', event => {
  if (event.target.name === 'decision') {
    const approved = event.target.value === 'approved';
    document.querySelector('#points-label').hidden = !approved;
    const field = modal.querySelector('[name=awardedPoints]');
    field.required = approved;
    field.disabled = !approved;
  }
  if (event.target.closest('#event-search-form') && event.target.name === 'type') { state.eventType = event.target.value; render(); }
});

// Search filters as you type. Keep focus in the box after re-rendering.
document.addEventListener('input', event => {
  if (event.target.id !== 'event-query') return;
  state.eventSearch = event.target.value;
  const caret = event.target.selectionStart;
  render();
  const box = document.querySelector('#event-query');
  box.focus();
  box.setSelectionRange(caret, caret);
});

document.addEventListener('submit', async event => {
  const form = event.target;
  if (!['login-form', 'evidence-form', 'review-form', 'activity-form', 'event-import-form', 'event-publish-form', 'event-search-form'].includes(form.id)) return;
  event.preventDefault();
  if (form.id === 'event-search-form') return;
  const submit = form.querySelector('[type=submit]');
  submit.disabled = true;
  form.querySelector('.form-error').textContent = '';
  const data = new FormData(form), id = form.dataset.id;
  try {
    if (form.id === 'login-form') { await login(data.get('email'), data.get('password')); return; }
    if (form.id === 'event-import-form') {
      const file = data.get('file');
      if (!file?.size) throw new Error('Choose a CSV file.');
      if (file.size > 1024 * 1024) throw new Error('CSV files must be 1 MB or smaller.');
      state.eventPreview = await api('/events/import/preview', { method: 'POST', body: data });
      state.page = 'opportunities';
      modal.close();
      await load();
      return;
    }
    if (form.id === 'event-publish-form') {
      const result = await api('/events/import/confirm', { method: 'POST', body: JSON.stringify({ importId: id, rowNumbers: data.getAll('rowNumber').map(Number), reviewConfirmed: data.has('reviewConfirmed') }) });
      state.eventPreview = null;
      await load();
      toast(`Published ${result.published}. Skipped ${result.skipped}.`);
      return;
    }
    if (form.id === 'evidence-form') {
      data.set('activityId', id);
      if (!data.get('file').size) data.delete('file');
      await api('/submissions', { method: 'POST', body: data });
      toast('Sent for review.');
    }
    if (form.id === 'review-form') {
      await api(`/submissions/${id}/review`, { method: 'POST', body: JSON.stringify({ decision: data.get('decision'), feedback: data.get('feedback'), awardedPoints: data.get('awardedPoints') }) });
      toast('Review saved.');
    }
    if (form.id === 'activity-form') {
      await api(`/activities${id ? `/${id}` : ''}`, { method: id ? 'PATCH' : 'POST', body: JSON.stringify({ title: data.get('title'), instructions: data.get('instructions'), defaultPoints: data.get('defaultPoints'), active: id ? data.has('active') : true }) });
      toast('Activity saved.');
    }
    modal.close();
    await load();
  } catch (error) { form.querySelector('.form-error').textContent = error.message; }
  finally { submit.disabled = false; }
});

try {
  try { state.accounts = await api('/demo/accounts'); } catch { /* No demo accounts outside demo mode. */ }
  try { const session = await api('/auth/me'); state.user = session.user; state.csrfToken = session.csrfToken; } catch { /* Not signed in. */ }
  if (state.user) await load(); else renderLogin();
} catch (error) {
  root.innerHTML = '<p class="loading">CyberSpace could not load. Check that the server is running, then refresh.</p>';
  toast(error.message, true);
}
