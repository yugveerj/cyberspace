// Pages for Feature 3 (Portfolio Builder), Feature 4 (Skills Gap Tracker), and the instructor Students page.
// app.js passes in its shared helpers so both files use the same state and look.
import { downloadFile, portfolioHTML } from './portfolio-export.js';

const CATEGORIES = [['project', 'Project'], ['certification', 'Certification'], ['internship', 'Internship'], ['hackathon', 'Hackathon'], ['other', 'Other']];
const MAX_CAREERS = 3;

export function setupCareer(ctx) {
  const { state, api, escape, button, pageHead, date, toast, showModal, render, modal } = ctx;
  Object.assign(state, { careers: [], resources: [], gap: null, gapActive: null, portfolio: null, cohortGap: [], cohortPortfolios: [] });

  async function load() {
    if (state.user.role === 'student') {
      [state.careers, state.resources, state.gap, state.portfolio] = await Promise.all([
        api('/careers'), api('/resources'), api('/me/skills-gap'), api('/me/portfolio'),
      ]);
    } else {
      [state.cohortGap, state.cohortPortfolios] = await Promise.all([api('/cohort/skills-gap'), api('/cohort/portfolios')]);
    }
  }

  const categoryLabel = id => CATEGORIES.find(([value]) => value === id)?.[1] ?? id;
  const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  const titleCase = text => text.replaceAll('_', ' ').replace(/\b\w/g, c => c.toUpperCase());
  const shortDate = value => value ? new Date(`${value.slice(0, 10)}T12:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '';
  const meter = percent => `<div class="meter" role="presentation"><i style="width:${percent}%"></i></div>`;

  // ---------- Home page band (student) ----------

  function readinessBand(points) {
    const progress = state.gap?.progress ?? [];
    const careers = progress.length
      ? `<div class="band-careers">${progress.map(p => `<div class="band-career"><b>${escape(p.name)}</b>${meter(p.percent)}<em>${p.percent}%</em></div>`).join('')}</div>`
      : `<div class="band-empty"><span>Pick up to 3 careers to see how close you are to job ready.</span>${button('Pick careers', 'nav', 'skills')}</div>`;
    return `<section class="band" aria-label="Your progress">
      <div class="band-points"><strong>${points}</strong><span>points</span></div>
      ${careers}</section>`;
  }

  // ---------- Skills Gap Tracker (student) ----------

  function renderSkillsGap() {
    const gap = state.gap;
    const chosen = state.careers.filter(c => gap.selected.includes(c.id));
    if (!chosen.some(c => c.id === state.gapActive)) state.gapActive = chosen[0]?.id ?? null;
    const active = chosen.find(c => c.id === state.gapActive);

    const careerList = state.careers.map(c => {
      const on = gap.selected.includes(c.id);
      const full = !on && gap.selected.length >= MAX_CAREERS;
      const p = gap.progress.find(x => x.id === c.id);
      return `<li><div class="career-pick ${c.id === state.gapActive ? 'active' : ''}">
        <input type="checkbox" data-gap-career="${c.id}" ${on ? 'checked' : ''} ${full ? 'disabled' : ''} aria-label="Track ${escape(c.name)}">
        <span>${on ? `<button class="career-open" data-action="gap-tab" data-id="${c.id}">${escape(c.name)}</button>` : `<strong>${escape(c.name)}</strong>`}
          <small>${escape(c.track || '')}, ${c.skills.length} skills</small></span>
        <span class="pct">${p ? `${p.percent}%` : ''}</span></div></li>`;
    }).join('');

    let main = `<div class="panel empty">Tick a career under <strong>Your careers</strong> to see the skills it needs.</div>`;
    if (active) {
      const p = gap.progress.find(x => x.id === active.id);
      const skills = active.skills.map(s => `<label class="skill">
          <input type="checkbox" data-gap-skill="${s.id}" ${gap.checked.includes(s.id) ? 'checked' : ''}>
          <span><strong>${escape(s.name)}</strong><small>${escape(s.tip || '')}</small></span>
          ${gap.evidence.includes(s.id) ? '<span class="chip good">In portfolio</span>' : ''}</label>`).join('');
      const next = p.nextSkills.length
        ? `<ul class="next-list">${p.nextSkills.map(s => `<li><strong>${escape(s.name)}</strong><small>${escape(s.tip || '')}</small></li>`).join('')}</ul>`
        : '<p>You have every skill on this list. Add portfolio entries that show them.</p>';
      const projects = active.projects.map(x => `<li class="row-main"><div><strong>${escape(x.title)}</strong><p>${escape(x.description || '')}</p></div>
          ${x.url ? `<div class="row-side"><a class="btn secondary small" href="${escape(x.url)}" target="_blank" rel="noopener noreferrer">Open</a></div>` : ''}</li>`).join('');
      main = `<section class="panel">
          <div class="panel-head"><h2>${escape(active.name)}</h2><p>${escape(active.description || '')}</p></div>
          <div class="skill-progress"><div class="skill-progress-top"><strong>${p.have} of ${p.total} skills</strong><span class="points">${p.percent}%</span></div>
            <progress max="100" value="${p.percent}" aria-label="${escape(active.name)} readiness"></progress></div>
          ${skills}</section>
        <section class="panel panel-pad"><h3 style="margin-bottom:12px">Work on next</h3>${next}</section>
        ${projects ? `<section class="panel"><div class="panel-head"><h3>Projects that show these skills</h3></div><ul class="rows">${projects}</ul></section>` : ''}`;
    }

    const n = gap.notes;
    const note = (name, label) => `<label>${label}<textarea name="${name}" maxlength="1000" rows="2">${escape(n[name])}</textarea></label>`;
    const resources = state.resources.map(r => `<li class="row-main"><div><a href="${escape(r.url)}" target="_blank" rel="noopener noreferrer"><strong>${escape(r.title)}</strong></a><p>${escape(r.description || '')}</p></div></li>`).join('');

    return `${pageHead('Skills gap', 'Pick up to 3 careers. Tick the skills you already have. The rest is your to-do list.', button('Download my progress', 'gap-export'))}
      <div class="split">
        <div class="stack">${main}</div>
        <aside class="stack">
          <section class="panel"><div class="panel-head"><h3>Your careers</h3><p>${gap.selected.length} of ${MAX_CAREERS} picked</p></div><ul class="rows career-list">${careerList}</ul></section>
          <form id="gap-notes-form" class="panel"><div class="panel-head"><h3>Notes</h3><p>Only you can see these.</p></div><div class="panel-pad form">
            ${note('strengths', 'Strengths')}${note('gaps', 'Gaps')}${note('evidence', 'Proof I have')}${note('priorities', 'Next priorities')}
            <p class="form-error" role="alert"></p><button class="btn secondary" type="submit">Save notes</button></div></form>
          ${resources ? `<section class="panel"><div class="panel-head"><h3>On campus and online</h3></div><ul class="rows">${resources}</ul></section>` : ''}
        </aside>
      </div>`;
  }

  function exportGap() {
    const gap = state.gap;
    const output = {
      exportedAt: new Date().toISOString(),
      careers: state.careers.filter(c => gap.selected.includes(c.id)).map(c => ({
        career: c.name,
        percent: gap.progress.find(p => p.id === c.id)?.percent ?? 0,
        have: c.skills.filter(s => gap.checked.includes(s.id)).map(s => s.name),
        missing: c.skills.filter(s => !gap.checked.includes(s.id)).map(s => s.name),
      })),
      notes: gap.notes,
    };
    downloadFile('cyberspace-skills-gap.json', JSON.stringify(output, null, 2), 'application/json');
  }

  // ---------- Portfolio Builder (student) ----------

  function entryRow(e, readOnly = false) {
    return `<li class="row-main">
      <div><div class="actions" style="gap:10px"><h3>${escape(e.title)}</h3><span class="chip plain">${escape(categoryLabel(e.category))}</span></div>
        <small>${escape(shortDate(e.date))}</small>
        <p>${escape(e.description)}</p>
        <div class="tags">${e.skills.map(s => `<span class="tag">${escape(s)}</span>`).join('')}</div>
        ${e.link ? `<p style="margin-top:8px"><a href="${escape(e.link)}" target="_blank" rel="noopener noreferrer">${escape(new URL(e.link).hostname)}</a></p>` : ''}</div>
      ${readOnly ? '' : `<div class="row-side">${button('Edit', 'pf-edit', e.id)}${button('Delete', 'pf-delete', e.id)}</div>`}</li>`;
  }

  function renderPortfolio() {
    const p = state.portfolio;
    const certsDone = p.certifications.filter(c => c.status === 'completed').length;

    const certs = p.certifications.map(c => `<div class="cert"><div><strong>${escape(c.name)}</strong><small style="display:block">${escape(c.provider || '')}</small></div>
        <select data-pf-cert="${c.id}" aria-label="${escape(c.name)} status">
          <option value="" ${!c.status ? 'selected' : ''}>Not started</option>
          <option value="planned" ${c.status === 'planned' ? 'selected' : ''}>Planned</option>
          <option value="completed" ${c.status === 'completed' ? 'selected' : ''}>Done</option></select></div>`).join('');

    const groups = {};
    for (const item of p.roadmap) (groups[item.category] ??= []).push(item);
    const roadmap = Object.entries(groups).map(([name, items]) => `<details class="roadmap-group"><summary><span>${escape(titleCase(name))}</span>
        <span class="muted">${items.filter(i => i.done).length} of ${items.length}</span></summary>
        ${items.map(i => `<label class="skill"><input type="checkbox" data-pf-roadmap="${i.id}" ${i.done ? 'checked' : ''}>
          <span><strong>${escape(i.title)}</strong><small>${escape(i.description || i.date_label || '')}</small></span><span></span></label>`).join('')}</details>`).join('');

    const timeline = [
      ...p.entries.map(e => ({ date: e.date, title: e.title, kind: categoryLabel(e.category) })),
      ...p.certifications.filter(c => c.status === 'completed').map(c => ({ date: c.updated_at.slice(0, 10), title: c.name, kind: 'Certification' })),
    ].sort((a, b) => b.date.localeCompare(a.date));

    return `${pageHead('Portfolio', 'Projects, certifications, internships, and competitions you can show an employer. Download it as a web page to share.', `${button('Download portfolio', 'pf-download')}${button('Add entry', 'pf-new', '', false)}`)}
      <div class="split">
        <div class="stack">
          <section><div class="section-head"><h2>Entries</h2><span>${plural(p.entries.length, 'entry', 'entries')}</span></div>
            <ul class="panel rows">${p.entries.map(e => entryRow(e)).join('') || `<li class="empty">Add your first project, certification, or competition. ${button('Add entry', 'pf-new', '', false)}</li>`}</ul></section>
          <section><div class="section-head"><h2>Roadmap</h2><span>${p.roadmap.filter(i => i.done).length} of ${p.roadmap.length} steps done</span></div>
            <div class="panel">${roadmap}</div></section>
        </div>
        <aside class="stack">
          <form id="pf-profile-form" class="panel"><div class="panel-head"><h3>${escape(p.profile.name)}</h3><p>Shown at the top of your downloaded portfolio.</p></div><div class="panel-pad form">
            <label>Headline<input name="headline" maxlength="120" value="${escape(p.profile.headline)}" placeholder="Cybersecurity student focused on security operations"></label>
            <label>About you<textarea name="bio" maxlength="500" rows="3">${escape(p.profile.bio)}</textarea></label>
            <p class="form-error" role="alert"></p><button class="btn secondary" type="submit">Save</button></div></form>
          <section class="panel"><div class="panel-head"><h3>Certifications</h3><p>${certsDone} of ${p.certifications.length} done</p></div>${certs}</section>
          <section class="panel"><div class="panel-head"><h3>Timeline</h3></div><div class="panel-pad">
            ${timeline.length ? `<ul class="timeline">${timeline.map(t => `<li><strong>${escape(t.title)}</strong><small style="display:block">${escape(t.kind)}, ${escape(shortDate(t.date))}</small></li>`).join('')}</ul>` : '<p class="muted">Your entries and finished certifications show up here.</p>'}</div></section>
        </aside>
      </div>`;
  }

  function entryDialog(id) {
    const e = state.portfolio.entries.find(x => x.id === id);
    const known = [...new Set(state.careers.flatMap(c => c.skills.map(s => s.name)))].sort();
    showModal(e ? 'Edit entry' : 'Add entry', 'Keep it short. An employer should get it in one read.', `<form id="pf-entry-form" data-id="${e?.id ?? ''}" class="form">
      <label>Title<input name="title" maxlength="100" required value="${escape(e?.title ?? '')}" placeholder="Home SOC lab"></label>
      <div class="filters"><label>Type<select name="category">${CATEGORIES.map(([v, l]) => `<option value="${v}" ${e?.category === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label>Date<input name="date" type="date" required value="${escape(e?.date ?? new Date().toISOString().slice(0, 10))}"></label></div>
      <label>What you did<textarea name="description" maxlength="500" rows="4" required>${escape(e?.description ?? '')}</textarea><small>Up to 500 characters.</small></label>
      <label>Skills<input name="skills" list="pf-skill-list" required value="${escape(e?.skills.join(', ') ?? '')}" placeholder="Alert triage, Python"><small>1 to 10, separated by commas. Skills that match a career skill count toward your skills gap.</small></label>
      <datalist id="pf-skill-list">${known.map(s => `<option value="${escape(s)}">`).join('')}</datalist>
      <label>Link <small>Optional. GitHub, a write-up, or a badge.</small><input name="link" type="url" value="${escape(e?.link ?? '')}" placeholder="https://"></label>
      <p class="form-error" role="alert"></p>
      <div class="modal-actions"><button class="btn secondary" type="button" data-action="close">Cancel</button><button class="btn" type="submit">Save entry</button></div></form>`);
  }

  // ---------- Students (instructor): progress, careers, and portfolios in one place ----------

  function renderStudents() {
    const gapById = new Map(state.cohortGap.map(s => [s.id, s]));
    const pfById = new Map(state.cohortPortfolios.map(s => [s.id, s]));
    const rows = state.report.map(s => {
      const careers = gapById.get(s.id)?.careers ?? [];
      const pf = pfById.get(s.id);
      const top = [...careers].sort((a, b) => b.percent - a.percent)[0];
      return `<details class="student"><summary>
          <span><strong>${escape(s.name)}</strong><small style="display:block">${escape(s.email)}</small></span>
          <span class="points">${s.totalPoints}</span>
          <span><small>${s.approved} approved, ${s.pending} waiting, ${s.needsRevision} need changes</small></span>
          <span>${s.completionRate}%<progress max="100" value="${s.completionRate}" aria-label="${escape(s.name)} completion"></progress></span>
          <span>${top ? `${escape(top.name)} <strong>${top.percent}%</strong>` : '<span class="muted">No career picked</span>'}</span>
        </summary>
        <div class="student-body">
          <div class="stack">
            <h3>Careers</h3>
            ${careers.length ? careers.map(c => `<div><div class="section-head" style="margin:0 0 4px"><span>${escape(c.name)}</span><strong>${c.percent}%</strong></div><progress max="100" value="${c.percent}" aria-label="${escape(c.name)}"></progress></div>`).join('') : '<p class="muted">Has not picked a career yet.</p>'}
            <p class="hint">Skills are ticked by the student.</p>
            ${pf ? `<p class="hint">Roadmap: ${pf.roadmapDone} of ${pf.roadmapTotal} steps. Certifications done: ${pf.certificationsDone}.</p>` : ''}
          </div>
          <div class="stack">
            <h3>Portfolio</h3>
            ${pf?.profile.headline ? `<p><strong>${escape(pf.profile.headline)}</strong></p>` : ''}
            ${pf?.entries.length ? `<ul class="panel rows">${pf.entries.map(e => entryRow(e, true)).join('')}</ul>` : '<p class="muted">No entries yet.</p>'}
          </div>
        </div></details>`;
    }).join('');
    return `${pageHead('Students', 'Everyone in your cohort. Open a student to see their careers and portfolio. You can view these but not edit them.', '<a class="btn secondary" href="/api/cohort/report.csv">Download CSV</a>')}
      <div class="panel">
        <div class="student-head"><span>Student</span><span>Points</span><span>Activities</span><span>Completion</span><span>Closest career</span></div>
        ${rows || '<p class="empty">No students in this cohort yet.</p>'}
      </div>`;
  }

  // ---------- Events ----------

  async function refreshGap() { state.gap = await api('/me/skills-gap'); render(); }
  async function refreshPortfolio() { state.portfolio = await api('/me/portfolio'); state.gap = await api('/me/skills-gap'); render(); }

  // Re-render but keep any open roadmap groups open.
  function renderKeepOpen() {
    const open = [...document.querySelectorAll('details[open] [data-pf-roadmap]')].map(el => el.dataset.pfRoadmap);
    render();
    for (const id of open) document.querySelector(`[data-pf-roadmap="${id}"]`)?.closest('details')?.setAttribute('open', '');
  }

  document.addEventListener('click', async event => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const { action, id } = target.dataset;
    try {
      if (action === 'gap-tab') { state.gapActive = Number(id); render(); }
      else if (action === 'gap-export') exportGap();
      else if (action === 'pf-new') entryDialog();
      else if (action === 'pf-edit') entryDialog(id);
      else if (action === 'pf-delete') {
        if (!confirm('Delete this entry? This cannot be undone.')) return;
        await api(`/me/portfolio/entries/${id}`, { method: 'DELETE' });
        toast('Entry deleted.');
        await refreshPortfolio();
      }
      else if (action === 'pf-download') {
        const name = state.portfolio.profile.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        downloadFile(`${name}-portfolio.html`, portfolioHTML({ ...state.portfolio, isDemo: state.user.email.endsWith('@example.test') }), 'text/html');
      }
      else if (action === 'opp-mark') {
        const [eventId, status] = id.split(':');
        const current = state.events.find(e => e.id === eventId)?.myStatus;
        await api(`/events/${eventId}/mark`, { method: 'PUT', body: JSON.stringify({ status: current === status ? null : status }) });
        state.events = (await api('/events')).events;
        render();
      }
    } catch (error) { toast(error.message, true); }
  });

  document.addEventListener('change', async event => {
    const el = event.target;
    try {
      if (el.dataset.gapCareer) {
        const id = Number(el.dataset.gapCareer);
        const ids = el.checked ? [...state.gap.selected, id] : state.gap.selected.filter(x => x !== id);
        state.gap = await api('/me/careers', { method: 'PUT', body: JSON.stringify({ roleIds: ids }) });
        if (el.checked) state.gapActive = id;
        render();
      } else if (el.dataset.gapSkill) {
        state.gap = await api(`/me/skills/${el.dataset.gapSkill}`, { method: 'PUT', body: JSON.stringify({ has: el.checked }) });
        render();
      } else if (el.dataset.pfRoadmap) {
        await api(`/me/roadmap/${el.dataset.pfRoadmap}`, { method: 'PUT', body: JSON.stringify({ done: el.checked }) });
        state.portfolio.roadmap.find(i => i.id === Number(el.dataset.pfRoadmap)).done = el.checked;
        renderKeepOpen();
      } else if (el.dataset.pfCert) {
        await api(`/me/certifications/${el.dataset.pfCert}`, { method: 'PUT', body: JSON.stringify({ status: el.value || null }) });
        state.portfolio = await api('/me/portfolio');
        renderKeepOpen();
      }
    } catch (error) { toast(error.message, true); render(); }
  });

  document.addEventListener('submit', async event => {
    const form = event.target;
    if (!['gap-notes-form', 'pf-profile-form', 'pf-entry-form'].includes(form.id)) return;
    event.preventDefault();
    const submit = form.querySelector('[type=submit]');
    submit.disabled = true;
    const error = form.querySelector('.form-error');
    error.textContent = '';
    const data = Object.fromEntries(new FormData(form));
    try {
      if (form.id === 'gap-notes-form') {
        await api('/me/gap-notes', { method: 'PUT', body: JSON.stringify(data) });
        toast('Notes saved.');
        await refreshGap();
      } else if (form.id === 'pf-profile-form') {
        await api('/me/portfolio/profile', { method: 'PUT', body: JSON.stringify(data) });
        toast('Saved.');
        await refreshPortfolio();
      } else {
        const body = { ...data, skills: data.skills.split(',').map(s => s.trim()).filter(Boolean) };
        const id = form.dataset.id;
        await api(id ? `/me/portfolio/entries/${id}` : '/me/portfolio/entries', { method: id ? 'PUT' : 'POST', body: JSON.stringify(body) });
        modal.close();
        toast('Entry saved.');
        await refreshPortfolio();
      }
    } catch (e) { error.textContent = e.message; }
    finally { submit.disabled = false; }
  });

  // Interested / Completed toggles on each event, for students.
  function opportunityMarks(e) {
    if (state.user.role !== 'student') return '';
    const b = (status, label) => `<button class="btn secondary small" data-action="opp-mark" data-id="${escape(e.id)}:${status}" aria-pressed="${e.myStatus === status}">${label}</button>`;
    return `<div class="event-marks">${b('interested', 'Interested')}${b('completed', 'Done')}</div>`;
  }

  return { load, readinessBand, renderSkillsGap, renderPortfolio, renderStudents, opportunityMarks };
}
