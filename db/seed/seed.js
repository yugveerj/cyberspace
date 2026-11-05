import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import { PROJECT_ROOT } from '../../server/config.js';
import { transaction } from '../../server/db.js';

// Parents before children so foreign keys work.
const TABLES = ['sources', 'career_tracks', 'roles', 'skills', 'role_skills', 'job_examples',
  'projects', 'certifications', 'courses', 'timeline_items'];

export async function readSeedCsv(table) {
  const text = await readFile(path.join(PROJECT_ROOT, 'db', 'seed', `${table}.csv`), 'utf8');
  return parse(text, { columns: true, skip_empty_lines: true, bom: true });
}

// Safe to run many times. Rows are inserted or updated by id.
export async function seedCareerData(db) {
  const data = {};
  for (const table of TABLES) data[table] = await readSeedCsv(table);
  await transaction(db, async client => {
    for (const table of TABLES) {
      const rows = data[table];
      if (!rows.length) continue;
      const columns = Object.keys(rows[0]);
      const marks = columns.map((_, i) => `$${i + 1}`).join(',');
      let sql = `INSERT INTO ${table} (${columns.join(',')}) VALUES (${marks})`;
      if (table === 'role_skills') {
        await client.query('DELETE FROM role_skills');
      } else {
        const updates = columns.filter(c => c !== 'id').map(c => `${c}=excluded.${c}`).join(',');
        sql += ` ON CONFLICT(id) DO UPDATE SET ${updates}`;
      }
      for (const row of rows) {
        await client.query(sql, columns.map(c => row[c] === '' ? null : row[c]));
      }
    }
  });
}
