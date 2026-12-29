import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Протокол benchmark запускается отдельно и только явно; общий unit-набор его не выполняет.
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
