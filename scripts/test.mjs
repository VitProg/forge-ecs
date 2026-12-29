import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// The benchmark protocol runs separately and only when explicitly requested; the general unit suite does not run it.
const files = (await readdir(new URL('../test/', import.meta.url)))
    .filter((name) => {
        return name.endsWith('.test.mjs') && name !== 'doraku.test.mjs';
    })
    .sort()
    .map((name) => {
        return fileURLToPath(new URL('../test/' + name, import.meta.url));
    });
const result = spawnSync(process.execPath, ['--test', ...files], {
    stdio: 'inherit',
});

process.exitCode = result.status ?? 1;
