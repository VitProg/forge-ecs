import { cp, mkdir, readFile, readdir, stat } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Demo code remains in its own repository; only its built static module is staged.
const source = process.argv[2];

if (!source || process.argv.length !== 3) {
    throw new Error(
        'Usage: node scripts/docs/stage-cubes.mjs <cubes-dist-native-directory>',
    );
}

const origin = resolve(source);
const target = fileURLToPath(
    new URL('../../site/public/demos/cubes/native/', import.meta.url),
);

for (const name of ['scene.js', 'scene.css']) {
    if (!(await stat(resolve(origin, name))).isFile()) {
        throw new Error(`Missing ${name}`);
    }
}

const code = await readFile(resolve(origin, 'scene.js'), 'utf8');

if (!code.includes('mountDemo')) {
    throw new Error('Native module must export mountDemo');
}

await mkdir(dirname(target), { recursive: true });
await cp(origin, target, { recursive: true });
console.log(
    `Staged Cubes native module (${(await readdir(origin)).length} root entries).`,
);
