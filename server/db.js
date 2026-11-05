import { DatabaseSync } from 'node:sqlite';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { PROJECT_ROOT } from './config.js';

// SQLite needs ? params and numbers for booleans.
const toSqlite = sql => sql.replace(/\$(\d+)/g, '?$1');
const toValue = v => v === undefined ? null : typeof v === 'boolean' ? Number(v) : v;

class Database {
  constructor(file) {
    this.sqlite = new DatabaseSync(file);
    this.sqlite.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
    this.queue = Promise.resolve();
    this.inTransaction = false;
  }

  run(sql, params = []) {
    const statement = this.sqlite.prepare(toSqlite(sql));
    const values = params.map(toValue);
    if (statement.columns().length) {
      const rows = statement.all(...values).map(row => ({ ...row }));
      return { rows, rowCount: rows.length };
    }
    const result = statement.run(...values);
    return { rows: [], rowCount: Number(result.changes) };
  }

  async query(sql, params) {
    // Wait so a plain query never runs inside someone else's transaction.
    while (this.inTransaction) await this.queue;
    return this.run(sql, params);
  }

  // One transaction at a time. SQLite only allows one writer anyway.
  transaction(action) {
    const client = { query: async (sql, params) => this.run(sql, params), exec: async sql => this.sqlite.exec(sql) };
    const result = this.queue.then(async () => {
      this.inTransaction = true;
      this.sqlite.exec('BEGIN IMMEDIATE');
      try {
        const value = await action(client);
        this.sqlite.exec('COMMIT');
        return value;
      } catch (error) {
        this.sqlite.exec('ROLLBACK');
        throw error;
      } finally {
        this.inTransaction = false;
      }
    });
    this.queue = result.catch(() => {});
    return result;
  }

  async end() {
    await this.queue;
    if (this.sqlite.isOpen) this.sqlite.close();
  }
}

export function openDb(config) {
  return new Database(config.dbFile);
}

export function transaction(db, action) {
  return db.transaction(action);
}

export async function migrate(db) {
  const folder = path.join(PROJECT_ROOT, 'db', 'migrations');
  const files = (await readdir(folder)).filter(f => f.endsWith('.sql')).sort();
  await transaction(db, async client => {
    await client.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, checksum TEXT NOT NULL, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
    for (const name of files) {
      const sql = await readFile(path.join(folder, name), 'utf8');
      const checksum = createHash('sha256').update(sql).digest('hex');
      const existing = await client.query('SELECT checksum FROM schema_migrations WHERE name = $1', [name]);
      if (existing.rowCount) {
        if (existing.rows[0].checksum !== checksum) throw new Error(`Migration ${name} was edited after it ran. Add a new migration instead.`);
        continue;
      }
      await client.exec(sql);
      await client.query('INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)', [name, checksum]);
    }
  });
}
