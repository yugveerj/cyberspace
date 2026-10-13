import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { startLocalPostgres, availablePort } from './local-postgres.js';

export async function startDevelopmentDatabase(dataDir,port,requestedEngine) {
  await mkdir(dataDir,{recursive:true,mode:0o700});
  const choiceFile = path.join(dataDir,'database-engine.json');
  let previous;
  try { previous=JSON.parse(await readFile(choiceFile,'utf8')).engine; } catch (error) { if (error.code !== 'ENOENT') throw error; }
  let engine=requestedEngine || previous || 'native';
  if (!['native','pglite'].includes(engine)) throw new Error('LOCAL_DB_ENGINE must be native or pglite.');
  if (previous && requestedEngine && previous!==requestedEngine) throw new Error('Changing database engines would show a different dataset. Use a new DATA_DIR instead.');
  if (engine==='native') {
    try {
      const local=await startLocalPostgres(dataDir,port);
      await writeFile(choiceFile,JSON.stringify({engine}),{mode:0o600});
      return {...local,engine};
    } catch(error) {
      if (previous || requestedEngine || !/shared memory.*Operation not permitted/s.test(error.message)) throw error;
      console.log('Native PostgreSQL is restricted here. Using persistent PGlite for this local demo.');
      engine='pglite';
    }
  }
  await availablePort(port);
  const db=await PGlite.create(path.join(dataDir,'pglite'));
  const server=new PGLiteSocketServer({db,port,host:'127.0.0.1'});
  server.addEventListener('error',event => console.error('Local database error:',event.detail?.code || 'connection error'));
  await server.start();
  await writeFile(choiceFile,JSON.stringify({engine}),{mode:0o600});
  return {engine,databaseUrl:`postgresql://postgres@127.0.0.1:${port}/postgres`,database:{stop:async () => {await server.stop(); await db.close();}}};
}
