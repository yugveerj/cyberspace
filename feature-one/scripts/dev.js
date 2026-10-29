import { fork } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { PROJECT_ROOT, getConfig } from '../src/config.js';
import { startDevelopmentDatabase } from './development-database.js';
import { createPool, migrate } from '../src/db.js';
import { seedDemo } from '../src/seed.js';
import { seedDemoOpportunities } from '../src/opportunities.js';

if (process.env.NODE_ENV === 'production') throw new Error('Use npm start with a department database in production.');
const dataDir = path.resolve(process.env.DATA_DIR || path.join(PROJECT_ROOT,'.local'));
await mkdir(path.join(dataDir,'uploads'),{ recursive:true,mode:0o700 });
let local, server, stopping = false;
async function stop(code=0) {
  if (stopping) return;
  stopping = true;
  if (server && server.exitCode === null && server.signalCode === null) {
    await new Promise(resolve => { server.once('exit',resolve); server.kill('SIGTERM'); });
  }
  if (local) await local.database.stop();
  process.exit(code);
}
process.on('SIGINT',() => stop()); process.on('SIGTERM',() => stop());
try {
  if (!process.env.DATABASE_URL) {
    console.log('Starting the project’s local PostgreSQL database…');
    local = await startDevelopmentDatabase(dataDir,Number(process.env.PG_PORT || 55432),process.env.LOCAL_DB_ENGINE);
  }
  // External databases are never seeded unless explicitly opted into demo mode.
  const env = { ...process.env, DATA_DIR:dataDir,DATABASE_URL:process.env.DATABASE_URL || local.databaseUrl,
    DEMO_MODE:local ? 'true' : (process.env.DEMO_MODE || 'false'),LOCAL_DB_ENGINE:local?.engine || '' };
  const pool = await createPool(getConfig(env));
  try {
    await migrate(pool);
    if (env.DEMO_MODE === 'true') { await seedDemo(pool,dataDir); await seedDemoOpportunities(pool); }
  } finally { await pool.end(); }
  server = fork(path.join(PROJECT_ROOT,'src/server.js'),[],{ env,stdio:'inherit' });
  server.once('exit',code => { if (!stopping) stop(code || 0); });
} catch (error) { console.error(error.message); await stop(1); }
