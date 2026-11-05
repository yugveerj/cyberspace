import { Pool } from 'pg';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { PROJECT_ROOT } from './config.js';

export async function createPool(config) {
  const ssl = config.ssl ? {
    rejectUnauthorized: true,
    ...(config.sslCaFile ? { ca: await readFile(config.sslCaFile, 'utf8') } : {}),
  } : undefined;
  return new Pool({ connectionString: config.databaseUrl, ssl, max: config.poolMax || 10, connectionTimeoutMillis: 5000 });
}

// Every operation in a transaction uses the same checked-out pg client.
export async function transaction(pool, action) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await action(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

export async function migrate(pool) {
  const files = (await readdir(path.join(PROJECT_ROOT, 'migrations'))).filter(f => f.endsWith('.sql')).sort();
  await transaction(pool, async client => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext('cyberspace:migrations'))");
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())');
    for (const name of files) {
      const sql = await readFile(path.join(PROJECT_ROOT, 'migrations', name), 'utf8');
      const checksum = createHash('sha256').update(sql).digest('hex');
      const existing = await client.query('SELECT checksum FROM schema_migrations WHERE name = $1', [name]);
      if (existing.rowCount) {
        if (existing.rows[0].checksum !== checksum) throw new Error(`Applied migration ${name} was edited. Add a new migration instead.`);
        continue;
      }
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)', [name, checksum]);
    }
  });
}
