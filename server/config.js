import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function getConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  if (production && env.DEMO_MODE === 'true') throw new Error('Demo accounts must be disabled in production.');
  const dataDir = path.resolve(env.DATA_DIR || path.join(PROJECT_ROOT, 'data'));
  // Number of proxies in front of the app (Render uses 1). Off by default.
  const trustProxy = env.TRUST_PROXY ? Number(env.TRUST_PROXY) : 0;
  if (!Number.isInteger(trustProxy) || trustProxy < 0 || trustProxy > 5) throw new Error('TRUST_PROXY must be a whole number from 0 to 5.');
  return {
    production,
    dataDir,
    uploadsDir: path.join(dataDir, 'uploads'),
    dbFile: env.DB_FILE || path.join(dataDir, 'cyberspace.db'),
    host: env.HOST || '127.0.0.1',
    port: Number(env.PORT || 3000),
    demoMode: !production && env.DEMO_MODE !== 'false',
    loginLimit: env.NODE_ENV === 'test' ? 500 : 30,
    trustProxy,
  };
}
