import { mkdir } from 'node:fs/promises';
import { getConfig } from './config.js';
import { createPool, migrate } from './db.js';
import { createApp } from './app.js';

const config = getConfig();
await mkdir(config.uploadsDir,{ recursive:true,mode:0o700 });
const pool = await createPool(config);
pool.on('error',error => console.error('Database connection error:',error.code || error.name));
await migrate(pool);
const server = createApp(pool,config).listen(config.port,config.host,() => {
  console.log(`CyberSpace is ready at http://${config.host}:${server.address().port}`);
  if (config.demoMode) console.log('Fictional demo accounts only. Choose a role on the sign-in screen.');
});
server.on('error',async error => { console.error(`Cannot start: ${error.code || error.message}`); await pool.end(); process.exit(1); });
let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  server.close(async () => { await pool.end(); process.exit(0); });
  server.closeIdleConnections();
  setTimeout(() => process.exit(1),8000).unref();
}
process.on('SIGINT',stop); process.on('SIGTERM',stop);
