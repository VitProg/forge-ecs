import { createHash } from 'node:crypto';
import { log } from 'node:console';
import { readFile } from 'node:fs/promises';
import { join, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const directory = resolve(process.argv[2] ?? join(root, 'site/public/demos'));
const sources = JSON.parse(await readFile(join(root, 'site/demo-sources.json'), 'utf8'));
let manifest;

try {
    manifest = JSON.parse(await readFile(join(directory, 'native-build.json'), 'utf8'));
} catch {
    throw new Error(
        'Demo assets are missing. Run corepack pnpm site:demos before building the site.',
    );
}

if (JSON.stringify(manifest.sources) !== JSON.stringify(sources)) {
    throw new Error(
        'Demo assets use stale source revisions. Rebuild with corepack pnpm site:demos.',
    );
}

for (const file of manifest.files) {
    const path = resolve(directory, file.path);
    const within = relative(directory, path);

    if (within.startsWith('..') || isAbsolute(within)) {
        throw new Error('Invalid demo asset path');
    }

    const bytes = await readFile(path);

    if (
        bytes.length !== file.bytes ||
        createHash('sha256')
            .update(bytes)
            .digest('hex') !== file.sha256
    ) {
        throw new Error(`Demo asset changed: ${file.path}`);
    }
}

for (const [id, source] of Object.entries(sources)) {
    for (const file of ['scene.js', 'scene.css']) {
        if (
            !manifest.files.some((entry) => {
                return entry.path === `${id}/native/${source.ref}/${file}`;
            })
        ) {
            throw new Error(`Missing native module: ${id}/${file}`);
        }
    }
}

log(
    `Verified ${manifest.files.length} demo assets from ${Object.keys(sources).length} pinned revisions.`,
);
