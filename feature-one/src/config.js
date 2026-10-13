import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function getConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  if (production && env.DEMO_MODE === 'true') throw new Error('Demo accounts must be disabled in production.');
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL is missing. Run npm run dev for the local demo.');
  const dataDir = path.resolve(env.DATA_DIR || path.join(PROJECT_ROOT, '.local'));
  return {
    production, dataDir, uploadsDir: path.join(dataDir, 'uploads'),
    databaseUrl: env.DATABASE_URL, host: env.HOST || '127.0.0.1',
    port: Number(env.PORT || 3000), demoMode: !production && env.DEMO_MODE === 'true',
    ssl: env.PG_SSL === 'true', sslCaFile: env.PG_SSL_CA_FILE,
    loginLimit: env.NODE_ENV === 'test' ? 500 : 30,
    poolMax: env.LOCAL_DB_ENGINE === 'pglite' ? 1 : 10,
  };
}
