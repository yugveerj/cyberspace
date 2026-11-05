import { mkdir } from 'node:fs/promises';
import { getConfig } from './config.js';
import { openDb, migrate } from './db.js';
import { createApp } from './app.js';
import { seedDemo } from './seed.js';
import { seedCareerData } from '../db/seed/seed.js';
import { seedDemoOpportunities } from './features/opportunities.js';

const config = getConfig();
await mkdir(config.uploadsDir, { recursive: true, mode: 0o700 });
const db = openDb(config);
await migrate(db);
await seedCareerData(db);
if (config.demoMode) {
  await seedDemo(db, config.dataDir);
  await seedDemoOpportunities(db);
}

const server = createApp(db, config).listen(config.port, config.host, () => {
  console.log(`CyberSpace is running at http://${config.host}:${server.address().port}`);
  if (config.demoMode) console.log('Demo mode: sign in with the demo buttons. All data is fake.');
});
server.on('error', async error => {
  console.error(`Cannot start: ${error.code || error.message}`);
  await db.end();
  process.exit(1);
});

let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  server.close(async () => { await db.end(); process.exit(0); });
  server.closeIdleConnections();
  setTimeout(() => process.exit(1), 8000).unref();
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
