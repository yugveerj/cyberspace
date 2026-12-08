import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { PROJECT_ROOT } from './config.js';
import { hashToken, newToken, verifyPassword, sessionCookie, readSessionCookie, HttpError, requireRole, text } from './security.js';
import { listActivities, saveActivity, submitEvidence, listSubmissions, serializeSubmission, reviewSubmission, progress, leaderboard, cohortReport } from './features/activities.js';
import { MAX_EVENT_FILE_BYTES,sampleEventCsv } from './features/event-import.js';
import { listOpportunities,markOpportunity,createOpportunityImport,getOpportunityImport,listOpportunityImports,publishOpportunityImport } from './features/opportunities.js';
import { registerSkillsGapRoutes } from './features/skills-gap.js';
import { registerPortfolioRoutes } from './features/portfolio.js';

const publicUser = u => ({ id:u.id, name:u.name, email:u.email, role:u.role, alias:u.leaderboard_alias, cohort:u.cohort_name });
const csvCell = value => '"' + String(value).replace(/^[=+@\-\t\r]/, "'$&").replaceAll('"', '""') + '"';

export function createApp(db, config) {
  const app = express();
  app.disable('x-powered-by');
  // Behind a host like Render, read the visitor's IP from the proxy so login limits are per visitor.
  if (config.trustProxy) app.set('trust proxy', config.trustProxy);
  app.use(helmet({ contentSecurityPolicy: { directives: { 'upgrade-insecure-requests': config.production ? [] : null } }, strictTransportSecurity: config.production ? undefined : false }));
  app.use(express.json({ limit:'32kb' }));
  app.use('/api', (_req,res,next) => { res.set('Cache-Control','no-store'); next(); });
  // Same-origin requests only. Proxy configuration must be explicit at handover.
  app.use('/api', (req,_res,next) => {
    if (['GET','HEAD','OPTIONS'].includes(req.method)) return next();
    const origin = req.get('origin');
    if (origin) {
      let supplied;
      try { supplied = new URL(origin).host; } catch { return next(new HttpError(403,'Unrecognized request origin.')); }
      if (supplied !== req.get('host')) return next(new HttpError(403,'Use this application to make changes.'));
    }
    next();
  });
  app.get('/api/health', async (_req,res) => {
    await db.query('SELECT 1'); res.json({ status:'ok' });
  });
  app.get('/api/demo/accounts', async (_req,res) => {
    if (!config.demoMode) throw new HttpError(404,'Not found.');
    const accounts = JSON.parse(await readFile(path.join(config.dataDir,'demo-accounts.json'),'utf8'));
    res.json(accounts.filter(a => a.visible));
  });
  app.post('/api/auth/login', rateLimit({ windowMs:15*60*1000, limit:config.loginLimit, standardHeaders:'draft-8', legacyHeaders:false, message:{error:'Too many login attempts. Try again in 15 minutes.'} }), async (req,res) => {
    const email = text(req.body.email,'Email',3,254).toLowerCase();
    const password = text(req.body.password,'Password',1,256);
    const { rows } = await db.query('SELECT u.*,c.name AS cohort_name FROM users u JOIN cohorts c ON c.id=u.cohort_id WHERE email=$1 AND active', [email]);
    const user = rows[0];
    if (!user || !await verifyPassword(password,user.password_hash)) throw new HttpError(401,'Email or password is incorrect.');
    const oldToken = readSessionCookie(req);
    if (oldToken) await db.query('DELETE FROM sessions WHERE token_hash=$1',[hashToken(oldToken)]);
    await db.query("DELETE FROM sessions WHERE expires_at < strftime('%Y-%m-%dT%H:%M:%fZ','now')");
    const token = newToken(), csrfToken = newToken();
    await db.query("INSERT INTO sessions (token_hash,user_id,csrf_token,expires_at) VALUES ($1,$2,$3,strftime('%Y-%m-%dT%H:%M:%fZ','now','+8 hours'))",[hashToken(token),user.id,csrfToken]);
    res.set('Set-Cookie',sessionCookie(token,config.production));
    res.json({ user:publicUser(user), csrfToken });
  });
  app.use('/api', async (req,_res,next) => {
    const token = readSessionCookie(req);
    if (!token) throw new HttpError(401,'Please sign in.');
    const { rows } = await db.query(`SELECT u.*,c.name AS cohort_name,s.csrf_token FROM sessions s JOIN users u ON u.id=s.user_id JOIN cohorts c ON c.id=u.cohort_id
      WHERE s.token_hash=$1 AND s.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now') AND u.active`,[hashToken(token)]);
    if (!rows.length) throw new HttpError(401,'Your session has expired. Please sign in again.');
    req.user = rows[0]; req.sessionHash = hashToken(token);
    if (!['GET','HEAD','OPTIONS'].includes(req.method) && req.get('X-CSRF-Token') !== req.user.csrf_token) throw new HttpError(403,'Refresh the page and try again.');
    next();
  });
  app.get('/api/auth/me', (req,res) => res.json({ user:publicUser(req.user), csrfToken:req.user.csrf_token }));
  app.post('/api/auth/logout', async (req,res) => {
    await db.query('DELETE FROM sessions WHERE token_hash=$1',[req.sessionHash]);
    res.set('Set-Cookie',sessionCookie('',config.production,true)); res.json({ ok:true });
  });
  app.get('/api/activities', async (req,res) => res.json(await listActivities(db,req.user)));
  app.post('/api/activities', async (req,res) => res.status(201).json(await saveActivity(db,req.user,req.body)));
  app.patch('/api/activities/:id', async (req,res) => res.json(await saveActivity(db,req.user,req.body,req.params.id)));
  const upload = multer({ storage:multer.memoryStorage(), limits:{ fileSize:5*1024*1024,files:1,fields:3,fieldSize:6000,parts:4 } });
  app.post('/api/submissions', (req,_res,next) => { requireRole(req.user,'student'); next(); }, upload.single('file'), async (req,res) => {
    res.status(201).json(await submitEvidence(db,req.user,req.body,req.file,config.uploadsDir));
  });
  app.get('/api/submissions', async (req,res) => res.json(await listSubmissions(db,req.user)));
  app.get('/api/submissions/:id', async (req,res) => res.json(serializeSubmission(await listSubmissions(db,req.user,req.params.id))));
  app.get('/api/submissions/:id/file', async (req,res,next) => {
    const row = await listSubmissions(db,req.user,req.params.id);
    if (!row.file_key) throw new HttpError(404,'No evidence file was uploaded.');
    res.type(row.file_type);
    res.download(path.join(config.uploadsDir,row.file_key),row.file_name,{ headers:{'Cache-Control':'no-store'} }, error => { if (error && !res.headersSent) next(new HttpError(404,'Evidence file is unavailable.')); });
  });
  app.post('/api/submissions/:id/review', async (req,res) => res.json(await reviewSubmission(db,req.user,req.params.id,req.body)));
  app.get('/api/progress', async (req,res) => { requireRole(req.user,'student'); res.json(await progress(db,req.user)); });
  app.get('/api/leaderboard', async (req,res) => res.json(await leaderboard(db,req.user)));
  app.get('/api/events', async (req,res) => res.json(await listOpportunities(db,req.user)));
  app.put('/api/events/:id/mark', async (req,res) => { await markOpportunity(db,req.user,req.params.id,req.body?.status ?? null); res.json({ ok:true }); });
  app.get('/api/events/sample.csv', (req,res) => {
    requireRole(req.user,'instructor');
    // Practice-file records differ from the preloaded cards, so the first upload
    // demonstrates publication. Uploading this file again demonstrates duplicates.
    const sample=sampleEventCsv().replaceAll('Demo: ','Demo: CSV practice - ').replaceAll('https://example.org/demo-','https://example.org/csv-practice-');
    res.attachment('cyberspace-opportunities-sample.csv').type('text/csv').send(sample);
  });
  app.get('/api/events/imports', async (req,res) => res.json(await listOpportunityImports(db,req.user)));
  app.get('/api/events/imports/:id', async (req,res) => res.json(await getOpportunityImport(db,req.user,req.params.id)));
  const eventUpload=multer({storage:multer.memoryStorage(),limits:{fileSize:MAX_EVENT_FILE_BYTES,files:1,fields:0,parts:2}});
  app.post('/api/events/import/preview', (req,_res,next) => {requireRole(req.user,'instructor');next();},eventUpload.single('file'),async (req,res) => {
    res.status(201).json(await createOpportunityImport(db,req.user,req.file));
  });
  app.post('/api/events/import/confirm',async (req,res) => res.json(await publishOpportunityImport(db,req.user,req.body)));
  app.get('/api/cohort/report', async (req,res) => res.json(await cohortReport(db,req.user)));
  app.get('/api/cohort/report.csv', async (req,res) => {
    const report = await cohortReport(db,req.user);
    const columns = ['Name','Email','Alias','Points','Approved activities','Awaiting review','Needs revision','Active activities','Completion %'];
    const rows = report.map(s => [s.name,s.email,s.alias,s.totalPoints,s.approved,s.pending,s.needsRevision,s.activeActivities,s.completionRate]);
    res.attachment('cyberspace-cohort-progress.csv').type('text/csv').send([columns,...rows].map(row => row.map(csvCell).join(',')).join('\r\n'));
  });
  registerSkillsGapRoutes(app,db);
  registerPortfolioRoutes(app,db);
  app.use('/api', (_req,_res,next) => next(new HttpError(404,'Endpoint not found.')));
  app.use(express.static(path.join(PROJECT_ROOT,'public'),{ etag:true, maxAge:0 }));
  app.use((_req,_res,next) => next(new HttpError(404,'Page not found.')));
  app.use((error,req,res,_next) => {
    let status = error.status || 500;
    let message = error.message;
    if (error instanceof multer.MulterError) {
      status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      const eventImport=req.path.startsWith('/api/events/import');
      message = error.code === 'LIMIT_FILE_SIZE' ? (eventImport?'Event CSV files must be 1 MB or smaller.':'Files must be 5 MB or smaller.') : (eventImport?'Upload one CSV file in the file field.':'Upload one evidence file and the supported fields.');
    }
    if (status >= 500) { console.error('Request failed:',error.code || error.name); message = 'Something went wrong. Please try again.'; }
    res.status(status).json({ error:message });
  });
  return app;
}
