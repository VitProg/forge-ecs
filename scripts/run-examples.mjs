import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const outputDirectory = new URL('../dist/examples/', import.meta.url);
const files = (await readdir(outputDirectory))
    .filter((name) => {
        return name.endsWith('.js');
    })
    .sort();

if (files.length === 0) {
    throw new Error('No compiled examples were found. Run the TypeScript build first.');
}

for (const name of files) {
    const path = fileURLToPath(new URL(name, outputDirectory));
    const result = spawnSync(process.execPath, [path], { stdio: 'inherit' });

    if (result.status !== 0) {
        process.exit(result.status ?? 1);
    }
}

console.log(`Examples: ${files.length} programs completed`);
