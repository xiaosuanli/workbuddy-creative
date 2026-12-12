import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

export function privateStore(dir = join(homedir(), '.xiaosuanli', 'workbuddy')) {
  function path(key) {
    if (!/^[a-zA-Z0-9-]+$/.test(key)) throw new Error('Invalid storage key');
    return join(dir, key + '.json');
  }
  return {
    async get(key) {
      try { return JSON.parse(await readFile(path(key), 'utf8')); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
    },
    async set(key, value) {
      await mkdir(dir, { mode: 0o700, recursive: true });
      const tmp = path(randomUUID());
      try {
        await writeFile(tmp, JSON.stringify(value), { flag: 'wx', mode: 0o600 });
        await rename(tmp, path(key));
      } finally { await rm(tmp, { force: true }); }
    },
    delete(key) { return rm(path(key), { force: true }); }
  };
}
