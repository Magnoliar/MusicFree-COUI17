import { execFile } from 'node:child_process';
import { cp, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
await exec(process.execPath, ['scripts/build.mjs'], {
    cwd: resolve(root, 'web-stage'),
});
const target = resolve(root, 'android/app/src/main/assets/disc-stage');
await mkdir(target, { recursive: true });
await cp(resolve(root, 'web-stage/dist/index.html'), resolve(target, 'index.html'));
console.log(`Synced disc stage to ${target}`);
