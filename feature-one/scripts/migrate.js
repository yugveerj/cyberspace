import { getConfig } from '../src/config.js';
import { createPool, migrate } from '../src/db.js';
const pool = await createPool(getConfig());
try { await migrate(pool); console.log('Database migrations are up to date.'); } finally { await pool.end(); }
