import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
const roots = ['server','server/features','db/seed','scripts','public','test'];
let count = 0;
for (const dir of roots) {
  for (const file of await readdir(dir)) {
    if (!file.endsWith('.js')) continue;
    const result = spawnSync(process.execPath,['--check',path.join(dir,file)],{ stdio:'inherit' });
    if (result.status) process.exit(result.status);
    count++;
  }
}
console.log(`${count} JavaScript files passed syntax checks.`);
