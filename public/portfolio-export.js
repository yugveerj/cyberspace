// Download a file made in the browser. Nothing is sent to the server.
export function downloadFile(filename, content, type = 'text/plain') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = String(filename || 'download');
  anchor.hidden = true;
  (document.body || document.documentElement).append(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    // Give the download a moment to start.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function evidenceURL(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value.trim());
    return ['http:', 'https:'].includes(url.protocol) && url.hostname ? url.href : '';
  } catch {
    return '';
  }
}

function readableDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const date = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return '';
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
}

// Build a standalone portfolio page with its own styles for screen and print.
export function portfolioHTML(state = {}) {
  const profile = state && typeof state.profile === 'object' && state.profile !== null ? state.profile : {};
  const entries = Array.isArray(state?.entries) ? state.entries.filter(entry => entry && typeof entry === 'object') : [];
  const name = typeof profile.name === 'string' && profile.name.trim() ? profile.name.trim() : 'Your name';
  const headline = typeof profile.headline === 'string' && profile.headline.trim() ? profile.headline.trim() : 'Cybersecurity portfolio';
  const bio = typeof profile.bio === 'string' ? profile.bio.trim() : '';
  const categories = new Set(entries.map(entry => typeof entry.category === 'string' ? entry.category.trim() : '').filter(Boolean));
  const skillNames = [...new Set(entries.flatMap(entry => Array.isArray(entry.skills) ? entry.skills.filter(skill => typeof skill === 'string' && skill.trim()).map(skill => skill.trim()) : []))];
  const cards = entries.map((entry, index) => {
    const link = evidenceURL(entry.link);
    const date = readableDate(entry.date);
    const skills = Array.isArray(entry.skills) ? entry.skills.filter(skill => typeof skill === 'string' && skill.trim()) : [];
    return `<article class="entry" aria-labelledby="entry-${index}">
      <div class="entry-meta"><span>${escapeHTML(entry.category || 'Portfolio entry')}</span>${date ? `<time datetime="${escapeHTML(entry.date)}">${escapeHTML(date)}</time>` : ''}</div>
      <h3 id="entry-${index}">${escapeHTML(entry.title || 'Untitled entry')}</h3>
      <p class="description">${escapeHTML(entry.description)}</p>
      ${skills.length ? `<ul class="tags" aria-label="Skills">${skills.map(skill => `<li>${escapeHTML(skill.trim())}</li>`).join('')}</ul>` : ''}
      ${link ? `<a class="evidence" href="${escapeHTML(link)}" target="_blank" rel="noopener noreferrer">View supporting evidence <span aria-hidden="true">↗</span></a><p class="print-url">${escapeHTML(link)}</p>` : ''}
    </article>`;
  }).join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${escapeHTML(`${name} — ${headline}`)}">
  <title>${escapeHTML(name)} | Cybersecurity portfolio</title>
  <style>
    :root { color-scheme: light; --navy:#152338; --muted:#5b6470; --red:#a82b36; --cream:#f6f3ed; --line:#dedfdc; }
    * { box-sizing:border-box; }
    body { margin:0; background:var(--cream); color:var(--navy); font:16px/1.65 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif; }
    a { color:var(--red); text-underline-offset:4px; }
    a:focus-visible { outline:3px solid var(--navy); outline-offset:5px; border-radius:2px; }
    .page { width:min(1040px,calc(100% - 64px)); margin:48px auto; background:#fff; border:1px solid var(--line); box-shadow:0 12px 50px #15233808; }
    .masthead { padding:28px 48px; display:flex; justify-content:space-between; gap:20px; border-bottom:1px solid var(--line); font-size:12px; letter-spacing:.14em; text-transform:uppercase; font-weight:750; }
    .brand { display:flex; align-items:center; gap:10px; }
    .brand-mark { display:inline-block; width:10px; height:10px; background:var(--red); transform:rotate(45deg); }
    .masthead-label { color:var(--muted); text-align:right; }
    .hero { padding:58px 48px 44px; border-bottom:1px solid var(--line); background:linear-gradient(110deg,#fff 55%,#faf8f4); }
    .eyebrow { margin:0 0 12px; font-size:12px; color:var(--red); letter-spacing:.15em; text-transform:uppercase; font-weight:750; }
    h1 { font-size:clamp(36px,6vw,64px); line-height:1.07; letter-spacing:-.045em; margin:0 0 20px; overflow-wrap:anywhere; }
    .headline { font-size:22px; line-height:1.4; margin:0 0 20px; font-weight:550; }
    .bio { color:var(--muted); max-width:720px; margin:0; white-space:pre-line; overflow-wrap:anywhere; }
    .demo { background:#fff3df; border:1px solid #e7c58a; padding:12px 16px; margin:0 0 28px; color:#6c460e; font-size:14px; }
    .stats { display:flex; flex-wrap:wrap; gap:36px; padding:25px 48px; background:#faf9f6; border-bottom:1px solid var(--line); }
    .stat { display:flex; gap:9px; align-items:baseline; }
    .stat strong { font-size:25px; line-height:1.2; }
    .stat span { font-size:13px; color:var(--muted); }
    main { padding:42px 48px 48px; }
    .section-heading { display:flex; justify-content:space-between; gap:16px; align-items:baseline; padding-bottom:18px; border-bottom:2px solid var(--navy); }
    h2 { font-size:23px; line-height:1.3; letter-spacing:-.02em; margin:0; }
    .section-heading p { font-size:13px; color:var(--muted); margin:0; }
    .entry { padding:30px 0; border-bottom:1px solid var(--line); break-inside:avoid; }
    .entry:last-child { border-bottom:0; padding-bottom:0; }
    .entry-meta { display:flex; gap:14px; justify-content:space-between; font-size:12px; line-height:1.5; color:var(--muted); margin-bottom:11px; }
    .entry-meta > span { color:var(--red); font-weight:750; letter-spacing:.06em; text-transform:uppercase; }
    .entry-meta time { white-space:nowrap; }
    h3 { font-size:24px; line-height:1.3; margin:0 0 12px; letter-spacing:-.02em; overflow-wrap:anywhere; }
    .description { margin:0 0 18px; max-width:800px; color:#435061; white-space:pre-line; overflow-wrap:anywhere; }
    .tags { display:flex; flex-wrap:wrap; gap:7px; padding:0; margin:0 0 18px; list-style:none; }
    .tags li { border:1px solid #dce1e6; background:#f4f6f8; color:#344256; padding:3px 10px; font-size:12px; border-radius:4px; overflow-wrap:anywhere; max-width:100%; }
    .evidence { font-size:13px; font-weight:700; }
    .print-url { display:none; }
    .empty { color:var(--muted); margin:28px 0 0; }
    footer { display:flex; flex-wrap:wrap; justify-content:space-between; gap:8px 20px; border-top:1px solid var(--line); padding:22px 48px; font-size:11px; color:var(--muted); }
    @media(max-width:640px) {
      .page { width:calc(100% - 24px); margin:12px auto; }
      .masthead,footer { padding:22px; }
      .masthead { font-size:10px; letter-spacing:.08em; }
      .hero { padding:36px 22px; }
      .headline { font-size:19px; }
      .stats { padding:22px; gap:18px 24px; }
      main { padding:30px 22px; }
      .section-heading { display:block; }
      .section-heading p { margin-top:7px; }
      .entry-meta { flex-wrap:wrap; gap:4px 14px; }
      h3 { font-size:22px; }
    }
    @media print {
      @page { margin:16mm; }
      body { background:#fff; font-size:10pt; }
      .page { width:100%; margin:0; border:0; box-shadow:none; }
      .masthead { padding:0 0 16px; }
      .hero { padding:30px 0 24px; background:#fff; }
      h1 { font-size:34pt; }
      .headline { font-size:16pt; }
      .stats { padding:18px 0; background:#fff; }
      main { padding:26px 0; }
      h2 { font-size:16pt; }
      h3 { font-size:15pt; }
      .entry { padding:22px 0; }
      .entry-meta,.tags li,.evidence { font-size:9pt; }
      .print-url { display:block; margin:5px 0 0; font-size:8pt; color:#435061; overflow-wrap:anywhere; }
      footer { padding:16px 0 0; font-size:8pt; }
      .demo { background:#fff; }
      a { color:var(--navy); }
      p,h2,h3 { orphans:3; widows:3; }
    }
  </style>
</head>
<body>
  <div class="page">
    <header class="masthead"><span class="brand"><span class="brand-mark" aria-hidden="true"></span>CyberSpace</span><span class="masthead-label">Cybersecurity portfolio</span></header>
    <section class="hero" aria-labelledby="portfolio-name">
      ${state?.isDemo ? '<p class="demo"><strong>Sample portfolio.</strong> This document contains demonstration data, not a verified record of real achievements.</p>' : ''}
      <p class="eyebrow">Learning, practice &amp; evidence</p>
      <h1 id="portfolio-name">${escapeHTML(name)}</h1>
      <p class="headline">${escapeHTML(headline)}</p>
      ${bio ? `<p class="bio">${escapeHTML(bio)}</p>` : ''}
    </section>
    <div class="stats" aria-label="Portfolio summary">
      <div class="stat"><strong>${entries.length}</strong><span>portfolio ${entries.length === 1 ? 'entry' : 'entries'}</span></div>
      <div class="stat"><strong>${categories.size}</strong><span>${categories.size === 1 ? 'category' : 'categories'}</span></div>
      <div class="stat"><strong>${skillNames.length}</strong><span>${skillNames.length === 1 ? 'skill' : 'skills'} represented</span></div>
    </div>
    <main>
      <div class="section-heading"><h2>Selected work &amp; achievements</h2><p>Documenting a journey in cybersecurity</p></div>
      ${cards || '<p class="empty">No portfolio entries have been added yet.</p>'}
    </main>
    <footer><span>Created with CyberSpace</span><span>Evidence and descriptions are provided by the portfolio owner.</span></footer>
  </div>
</body>
</html>`;
}
