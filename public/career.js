// Pages for Feature 3 (Portfolio Builder) and Feature 4 (Skills Gap Tracker).
// app.js passes in its shared helpers so both files use the same state and look.
import { downloadFile, portfolioHTML } from './portfolio-export.js';

const CATEGORIES = [['project', 'Project'], ['certification', 'Certification'], ['internship', 'Internship'], ['hackathon', 'Hackathon'], ['other', 'Other']];
const MAX_CAREERS = 3;

export function setupCareer(ctx) {
  const { state, api, escape, button, header, stat, toast, showModal, render, modal } = ctx;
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
  const prettyDate = value => value ? new Date(`${value.slice(0, 10)}T12:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '';

  // ---------- Skills Gap Tracker (student) ----------

  function renderSkillsGap() {
    const gap = state.gap;
    const chosen = state.careers.filter(c => gap.selected.includes(c.id));
    if (!chosen.some(c => c.id === state.gapActive)) state.gapActive = chosen[0]?.id ?? null;
    const allSkills = [...new Set(chosen.flatMap(c => c.skills.map(s => s.id)))];
    const have = allSkills.filter(id => gap.checked.includes(id)).length;

    const picker = state.careers.map(c => {
      const on = gap.selected.includes(c.id);
      const full = !on && gap.selected.length >= MAX_CAREERS;
      return `<label class="check-label career-choice"><input type="checkbox" data-gap-career="${c.id}" ${on ? 'checked' : ''} ${full ? 'disabled' : ''}>
        <span><strong>${escape(c.name)}</strong><small> · ${escape(c.track || '')} · ${c.skills.length} skills</small></span></label>`;
    }).join('');

    let detail = '<div class="panel empty">Pick at least one career above to see its skills.</div>';
    const active = chosen.find(c => c.id === state.gapActive);
    if (active) {
      const progress = gap.progress.find(p => p.id === active.id);
      const tabs = chosen.map(c => {
        const p = gap.progress.find(x => x.id === c.id);
        return `<button class="btn ${c.id === active.id ? '' : 'secondary'} small" data-action="gap-tab" data-id="${c.id}" aria-pressed="${c.id === active.id}">${escape(c.name)} · ${p.percent}%</button>`;
      }).join('');
      const skills = active.skills.map(s => `<label class="skill-row">
          <input type="checkbox" data-gap-skill="${s.id}" ${gap.checked.includes(s.id) ? 'checked' : ''}>
          <span><strong>${escape(s.name)}</strong><small>${escape(s.tip || '')}</small></span>
          ${gap.evidence.includes(s.id) ? '<span class="pill approved">In portfolio</span>' : ''}
          <span class="pill">${s.category === 'tool_or_framework' ? 'Tool' : 'Skill'}</span></label>`).join('');
      const next = progress.nextSkills.length
        ? progress.nextSkills.map(s => `<li><strong>${escape(s.name)}</strong> — ${escape(s.tip || '')}</li>`).join('')
        : '<li>You checked every skill for this career. Add portfolio entries to back them up.</li>';
      detail = `<div class="tab-row">${tabs}</div>
        <div class="panel"><div class="panel-title"><h2>${escape(active.name)}</h2><p>${escape(active.description || '')}</p></div>
          <div class="panel-body"><progress max="100" value="${progress.percent}" aria-label="${escape(active.name)} readiness"></progress>
          <p>${progress.have} of ${progress.total} skills checked · <strong>${progress.percent}%</strong></p>${skills}</div></div>
        <div class="panel"><div class="panel-title"><h2>Work on next</h2></div><div class="panel-body"><ul class="plain-list">${next}</ul></div></div>`;
    }

    const steps = chosen.map(c => `<div class="card"><h3>${escape(c.name)}</h3>${c.projects.map(p => `<div><strong>${escape(p.title)}</strong>
        <p class="hint">${escape(p.description || '')}${p.url ? ` <a href="${escape(p.url)}" target="_blank" rel="noopener noreferrer">Open ↗</a>` : ''}</p></div>`).join('') || '<p class="hint">No suggestions yet.</p>'}</div>`).join('');
    const resources = state.resources.map(r => `<li><a href="${escape(r.url)}" target="_blank" rel="noopener noreferrer">${escape(r.title)} ↗</a> — ${escape(r.description || '')}</li>`).join('');
    const n = gap.notes;
    const note = (name, label) => `<label>${label}<textarea name="${name}" maxlength="1000" rows="3">${escape(n[name])}</textarea></label>`;

    return `${header('Skills gap tracker', 'Pick up to 3 careers, check the skills you have, and see what to work on next.', button('Download my progress', 'gap-export'))}
      <div class="stats">${stat('Careers picked', `${gap.selected.length} / ${MAX_CAREERS}`, 'You can change these any time')}${stat('Skills checked', have, 'Across your careers')}${stat('Skills left', allSkills.length - have, 'Not checked yet')}${stat('Overall', allSkills.length ? `${Math.round(have / allSkills.length * 100)}%` : '0%', 'Of all skills for your careers')}</div>
      <div class="panel"><div class="panel-title"><h2>Pick careers</h2><p>${gap.selected.length} of ${MAX_CAREERS} picked.</p></div><div class="panel-body career-picker">${picker}</div></div>
      ${detail}
      ${chosen.length ? `<div class="section-head"><h2>Suggested next steps</h2></div><div class="cards">${steps}</div>` : ''}
      ${resources ? `<div class="panel"><div class="panel-title"><h2>Campus and general resources</h2></div><div class="panel-body"><ul class="plain-list">${resources}</ul></div></div>` : ''}
      <form id="gap-notes-form" class="panel form"><div class="panel-title"><h2>My notes</h2><p>Only you can see these.</p></div><div class="panel-body form">
        ${note('strengths', 'Strengths')}${note('gaps', 'Gaps')}${note('evidence', 'Evidence I have')}${note('priorities', 'Next priorities')}
        <p class="form-error" role="alert"></p><button class="btn" type="submit">Save notes</button></div></form>`;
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

  // ---------- Skills Gap (instructor) ----------

  function renderCohortGap() {
    const rows = state.cohortGap.map(s => `<tr><td><strong>${escape(s.name)}</strong></td><td>${s.careers.length
      ? s.careers.map(c => `${escape(c.name)} <strong>${c.percent}%</strong>`).join('<br>') : '<span class="muted">No careers picked yet</span>'}</td></tr>`).join('');
    return `${header('Career readiness', 'Each student\'s chosen careers and how many of the skills they have checked. Skills are self-reported.')}
      <div class="panel table-wrap"><table><thead><tr><th>Student</th><th>Careers and readiness</th></tr></thead><tbody>${rows || '<tr><td colspan="2" class="empty">No students yet.</td></tr>'}</tbody></table></div>`;
  }

  // ---------- Portfolio Builder (student) ----------

  function entryCard(e, readOnly = false) {
    return `<article class="card"><div class="card-top"><span class="pill approved">${escape(categoryLabel(e.category))}</span><small>${escape(prettyDate(e.date))}</small></div>
      <h3>${escape(e.title)}</h3><p>${escape(e.description)}</p>
      <div class="tag-row">${e.skills.map(s => `<span class="pill">${escape(s)}</span>`).join('')}</div>
      ${e.link ? `<a href="${escape(e.link)}" target="_blank" rel="noopener noreferrer">Supporting link ↗</a>` : ''}
      ${readOnly ? '' : `<div class="card-foot">${button('Edit', 'pf-edit', e.id)}${button('Delete', 'pf-delete', e.id)}</div>`}</article>`;
  }

  function renderPortfolio() {
    const p = state.portfolio;
    const skills = new Set(p.entries.flatMap(e => e.skills.map(s => s.toLowerCase())));
    const done = p.roadmap.filter(i => i.done).length;
    const certsDone = p.certifications.filter(c => c.status === 'completed').length;

    const certs = p.certifications.map(c => `<div class="progress-card"><div class="progress-copy"><h3>${escape(c.name)}</h3>
        <p>${escape(c.provider || '')}${c.target_date ? ` · Example target ${escape(prettyDate(c.target_date))}` : ''}</p></div>
        <select data-pf-cert="${c.id}" aria-label="${escape(c.name)} status">
          <option value="" ${!c.status ? 'selected' : ''}>Not started</option>
          <option value="planned" ${c.status === 'planned' ? 'selected' : ''}>Planned</option>
          <option value="completed" ${c.status === 'completed' ? 'selected' : ''}>Completed</option></select></div>`).join('');

    const groups = {};
    for (const item of p.roadmap) (groups[item.category] ??= []).push(item);
    const roadmap = Object.entries(groups).map(([name, items]) => `<details class="roadmap-group"><summary><strong>${escape(titleCase(name))}</strong>
        <span class="muted">${items.filter(i => i.done).length} / ${items.length} done</span></summary>
        ${items.map(i => `<label class="skill-row"><input type="checkbox" data-pf-roadmap="${i.id}" ${i.done ? 'checked' : ''}>
          <span><strong>${escape(i.title)}</strong><small>${escape(i.date_label || '')}${i.description ? ` · ${escape(i.description)}` : ''}</small></span></label>`).join('')}</details>`).join('');

    // Timeline: entries and finished certifications, newest first.
    const timeline = [
      ...p.entries.map(e => ({ date: e.date, title: e.title, kind: categoryLabel(e.category) })),
      ...p.certifications.filter(c => c.status === 'completed').map(c => ({ date: c.updated_at.slice(0, 10), title: c.name, kind: 'Certification milestone' })),
    ].sort((a, b) => b.date.localeCompare(a.date));

    return `${header('Portfolio builder', 'Record projects, certifications, internships, and hackathons you can show an employer.', `<div class="opportunity-actions">${button('Download portfolio', 'pf-download')}${button('Add entry', 'pf-new', '', false)}</div>`)}
      <div class="stats">${stat('Entries', p.entries.length, 'Portfolio items')}${stat('Skills shown', skills.size, 'Unique skills across entries')}${stat('Roadmap steps', `${done} / ${p.roadmap.length}`, 'Checked off')}${stat('Certifications', `${certsDone} / ${p.certifications.length}`, 'Completed')}</div>
      <form id="pf-profile-form" class="panel"><div class="panel-title"><h2>${escape(p.profile.name)}</h2><p>Shown at the top of your downloaded portfolio.</p></div><div class="panel-body form">
        <label>Headline<input name="headline" maxlength="120" value="${escape(p.profile.headline)}" placeholder="Cybersecurity student focused on security operations"></label>
        <label>Short bio<textarea name="bio" maxlength="500" rows="3">${escape(p.profile.bio)}</textarea></label>
        <p class="form-error" role="alert"></p><button class="btn" type="submit">Save profile</button></div></form>
      <div class="section-head"><h2>Entries</h2><span>${p.entries.length} total</span></div>
      <div class="cards">${p.entries.map(e => entryCard(e)).join('') || '<div class="panel empty">No entries yet. Choose Add entry to start.</div>'}</div>
      <div class="section-head"><h2>Certifications</h2><span>${certsDone} completed</span></div>
      <div class="panel">${certs}</div>
      <div class="section-head"><h2>Roadmap</h2><span>From the career roadmap and workforce study checklist</span></div>
      <div class="panel panel-body">${roadmap}</div>
      <div class="section-head"><h2>My timeline</h2></div>
      <div class="panel panel-body">${timeline.length ? `<div class="timeline">${timeline.map(t => `<div><h3>${escape(t.title)}</h3><small>${escape(t.kind)} · ${escape(prettyDate(t.date))}</small></div>`).join('')}</div>` : '<p class="muted">Your entries and finished certifications show up here.</p>'}</div>`;
  }

  function entryDialog(id) {
    const e = state.portfolio.entries.find(x => x.id === id);
    const known = [...new Set(state.careers.flatMap(c => c.skills.map(s => s.name)))].sort();
    showModal(e ? 'Edit entry' : 'Add portfolio entry', 'Up to 500 characters and 1 to 10 skills.', `<form id="pf-entry-form" data-id="${e?.id ?? ''}" class="form">
      <label>Title<input name="title" maxlength="100" required value="${escape(e?.title ?? '')}"></label>
      <label>Category<select name="category">${CATEGORIES.map(([v, l]) => `<option value="${v}" ${e?.category === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>Date<input name="date" type="date" required value="${escape(e?.date ?? new Date().toISOString().slice(0, 10))}"></label>
      <label>Description<textarea name="description" maxlength="500" rows="4" required>${escape(e?.description ?? '')}</textarea></label>
      <label>Skills <small>Separate with commas. Names that match a career skill count in your skills gap.</small><input name="skills" list="pf-skill-list" required value="${escape(e?.skills.join(', ') ?? '')}"></label>
      <datalist id="pf-skill-list">${known.map(s => `<option value="${escape(s)}">`).join('')}</datalist>
      <label>Supporting link <small>Optional. GitHub, a write-up, or a badge.</small><input name="link" type="url" value="${escape(e?.link ?? '')}" placeholder="https://"></label>
      <p class="form-error" role="alert"></p><div class="modal-actions"><button class="btn" type="submit">Save entry</button></div></form>`);
  }

  // ---------- Portfolio (instructor) ----------

  function renderCohortPortfolios() {
    const list = state.cohortPortfolios.map(s => `<details class="panel roadmap-group"><summary><strong>${escape(s.name)}</strong>
        <span class="muted">${plural(s.entries.length, 'entry', 'entries')} · ${s.roadmapDone}/${s.roadmapTotal} roadmap steps · ${plural(s.certificationsDone, 'certification')}</span></summary>
        <div class="panel-body">${s.profile.headline ? `<p><strong>${escape(s.profile.headline)}</strong></p>` : ''}${s.profile.bio ? `<p>${escape(s.profile.bio)}</p>` : ''}
        <div class="cards">${s.entries.map(e => entryCard(e, true)).join('') || '<p class="muted">No entries yet.</p>'}</div></div></details>`).join('');
    return `${header('Student portfolios', 'Read-only. Students write and edit their own entries.')}${list || '<div class="panel empty">No students yet.</div>'}`;
  }

  // ---------- Events ----------

  async function refreshGap() { state.gap = await api('/me/skills-gap'); render(); }
  async function refreshPortfolio() { state.portfolio = await api('/me/portfolio'); state.gap = await api('/me/skills-gap'); render(); }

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
        if (!confirm('Delete this portfolio entry?')) return;
        await api(`/me/portfolio/entries/${id}`, { method: 'DELETE' }); toast('Entry deleted.'); await refreshPortfolio();
      }
      else if (action === 'pf-download') {
        const name = state.portfolio.profile.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        downloadFile(`${name}-portfolio.html`, portfolioHTML({ ...state.portfolio, isDemo: state.user.email.endsWith('@example.test') }), 'text/html');
      }
      else if (action === 'opp-mark') {
        const [eventId, status] = id.split(':');
        const current = state.events.find(e => e.id === eventId)?.myStatus;
        await api(`/events/${eventId}/mark`, { method: 'PUT', body: JSON.stringify({ status: current === status ? null : status }) });
        const feed = await api('/events'); state.events = feed.events; render();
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
        const item = state.portfolio.roadmap.find(i => i.id === Number(el.dataset.pfRoadmap)); item.done = el.checked;
        const open = el.closest('details')?.open; render();
        if (open) document.querySelector(`[data-pf-roadmap="${item.id}"]`)?.closest('details')?.setAttribute('open', '');
      } else if (el.dataset.pfCert) {
        await api(`/me/certifications/${el.dataset.pfCert}`, { method: 'PUT', body: JSON.stringify({ status: el.value || null }) });
        await refreshPortfolio();
      }
    } catch (error) { toast(error.message, true); render(); }
  });

  document.addEventListener('submit', async event => {
    const form = event.target;
    if (!['gap-notes-form', 'pf-profile-form', 'pf-entry-form'].includes(form.id)) return;
    event.preventDefault();
    const submit = form.querySelector('[type=submit]'); submit.disabled = true;
    const error = form.querySelector('.form-error'); error.textContent = '';
    const data = Object.fromEntries(new FormData(form));
    try {
      if (form.id === 'gap-notes-form') {
        await api('/me/gap-notes', { method: 'PUT', body: JSON.stringify(data) }); toast('Notes saved.'); await refreshGap();
      } else if (form.id === 'pf-profile-form') {
        await api('/me/portfolio/profile', { method: 'PUT', body: JSON.stringify(data) }); toast('Profile saved.'); await refreshPortfolio();
      } else {
        const body = { ...data, skills: data.skills.split(',').map(s => s.trim()).filter(Boolean) };
        const id = form.dataset.id;
        await api(id ? `/me/portfolio/entries/${id}` : '/me/portfolio/entries', { method: id ? 'PUT' : 'POST', body: JSON.stringify(body) });
        modal.close(); toast('Entry saved.'); await refreshPortfolio();
      }
    } catch (e) { error.textContent = e.message; }
    finally { submit.disabled = false; }
  });

  // Buttons for students on each opportunity card.
  function opportunityMarks(e) {
    if (state.user.role !== 'student') return '';
    const b = (status, label) => `<button class="btn ${e.myStatus === status ? '' : 'secondary'} small" data-action="opp-mark" data-id="${escape(e.id)}:${status}" aria-pressed="${e.myStatus === status}">${label}</button>`;
    return `<div class="opportunity-actions">${b('interested', e.myStatus === 'interested' ? '★ Interested' : '☆ Interested')}${b('completed', e.myStatus === 'completed' ? '✓ Completed' : 'Mark completed')}</div>`;
  }

  return { load, renderSkillsGap, renderCohortGap, renderPortfolio, renderCohortPortfolios, opportunityMarks };
}
