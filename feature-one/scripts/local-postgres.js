import EmbeddedPostgres from 'embedded-postgres';
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import net from 'node:net';

export async function availablePort(port=0) {
  const server = net.createServer();
  await new Promise((resolve,reject) => { server.once('error',reject); server.listen(port,'127.0.0.1',resolve); });
  const selected = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return selected;
}

export async function startLocalPostgres(dataDir,port) {
  await mkdir(dataDir,{ recursive:true,mode:0o700 });
  await mkdir(path.join(dataDir,'run'),{ recursive:true,mode:0o700 });
  await availablePort(port);
  const configFile = path.join(dataDir,'postgres-credentials.json');
  let credentials;
  try { credentials = JSON.parse(await readFile(configFile,'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (!credentials) {
    credentials = { user:'cyberspace_local', password:randomBytes(24).toString('hex') };
    await writeFile(configFile,JSON.stringify(credentials),{ mode:0o600,flag:'wx' });
  }
  const databaseDir = path.join(dataDir,'postgres');
  const messages = [];
  const record = message => { messages.push(String(message)); if (messages.length>15) messages.shift(); };
  const database = new EmbeddedPostgres({ databaseDir,port,...credentials,authMethod:'scram-sha-256',persistent:true,createPostgresUser:false,
    postgresFlags:['-h','127.0.0.1','-k',path.join(dataDir,'run')],initdbFlags:['--encoding=UTF8'],onLog:record,onError:record });
  try {
    let initialized = true;
    try { await access(path.join(databaseDir,'PG_VERSION')); } catch { initialized = false; }
    if (!initialized) await database.initialise();
    await database.start();
    const client = database.getPgClient('postgres','127.0.0.1');
    try {
      await client.connect();
      if (!(await client.query("SELECT 1 FROM pg_database WHERE datname='cyberspace'")).rowCount) await client.query('CREATE DATABASE cyberspace');
    } finally { await client.end(); }
    const url = new URL(`postgresql://127.0.0.1:${port}/cyberspace`);
    url.username = credentials.user; url.password = credentials.password;
    return { database, databaseUrl:url.href };
  } catch (error) {
    // Never print connection strings or generated passwords.
    throw new Error(`Could not start local PostgreSQL: ${error?.message || 'startup failed'}. ${messages.slice(-3).join(' ').replaceAll(credentials.password,'[redacted]')}`);
  }
}
