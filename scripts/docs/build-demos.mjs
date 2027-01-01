import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { log } from 'node:console';
import {
    access,
    cp,
    mkdir,
    mkdtemp,
    readFile,
    readdir,
    realpath,
    rm,
    stat,
    writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const registry = JSON.parse(await readFile(join(root, 'site/demo-sources.json'), 'utf8'));
const localSources = new Map();
const args = process.argv.slice(2);
let install = true;

for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--skip-install') {
        install = false;
    } else if (args[index] === '--source') {
        const value = args[++index] ?? '';
        const separator = value.indexOf('=');
        const id = value.slice(0, separator);

        if (separator < 1 || !Object.hasOwn(registry, id)) {
            throw new Error(
                'Expected --source <cubes|city|nbody|settlement>=<repository-directory>',
            );
        }

        localSources.set(id, resolve(value.slice(separator + 1)));
    } else {
        throw new Error(`Unknown argument: ${args[index]}`);
    }
}

function run(command, commandArgs, cwd, capture = false) {
    const result = spawnSync(command, commandArgs, {
        cwd,
        stdio: capture ? 'pipe' : 'inherit',
        encoding: 'utf8',
        windowsHide: true,
    });

    if (result.error) {
        throw result.error;
    }

    if (result.status !== 0) {
        throw new Error(
            `${command} ${commandArgs[0]} failed: ${result.stderr ?? result.status}`,
        );
    }

    return result.stdout?.trim() ?? '';
}

async function corepackEntry() {
    const paths = [
        dirname(process.execPath),
        ...(process.env.PATH ?? '').split(delimiter),
    ];

    for (const directory of paths) {
        const candidates = [
            join(directory, 'node_modules/corepack/dist/corepack.js'),
            join(directory, '../lib/node_modules/corepack/dist/corepack.js'),
            join(directory, 'corepack'),
        ];

        for (const candidate of candidates) {
            try {
                const target = await realpath(candidate);

                if (target.endsWith('.js') && (await stat(target)).isFile()) {
                    return target;
                }
            } catch {
                // Continue looking in the executable search path.
            }
        }
    }

    throw new Error(
        'Corepack was not found. Enable Corepack before building demo assets.',
    );
}

async function inventory(directory, prefix = '') {
    const files = [];

    for (const entry of await readdir(directory, { withFileTypes: true })) {
        const name = prefix + entry.name;
        const full = join(directory, entry.name);

        if (entry.isSymbolicLink()) {
            throw new Error(`Unexpected symlink in static demo output: ${name}`);
        }

        if (entry.isDirectory()) {
            files.push(...(await inventory(full, `${name}/`)));
        } else if (entry.isFile()) {
            const bytes = await readFile(full);

            files.push({
                path: name,
                bytes: bytes.length,
                sha256: createHash('sha256')
                    .update(bytes)
                    .digest('hex'),
            });
        }
    }

    return files.sort((left, right) => {
        return left.path.localeCompare(right.path);
    });
}

const workspace = await mkdtemp(join(tmpdir(), 'forge-ecs-demo-build-'));
const payload = join(workspace, 'payload');
const corepack = await corepackEntry();
const manifest = { sources: registry, files: [] };

try {
    for (const [id, source] of Object.entries(registry)) {
        if (
            !/^[a-f0-9]{40}$/.test(source.ref) ||
            source.repository !== `VitProg/forge-ecs-${id}`
        ) {
            throw new Error(`Invalid pinned demo source: ${id}`);
        }

        const directory = localSources.get(id) ?? join(workspace, id);

        if (!localSources.has(id)) {
            await mkdir(directory);
            run('git', ['init', '--quiet'], directory);
            run(
                'git',
                [
                    'fetch',
                    '--depth=1',
                    `https://github.com/${source.repository}.git`,
                    source.ref,
                ],
                directory,
            );
            run('git', ['checkout', '--quiet', '--detach', 'FETCH_HEAD'], directory);
        }

        const actual = run('git', ['rev-parse', 'HEAD'], directory, true);

        if (actual !== source.ref) {
            throw new Error(`${id}: HEAD differs from site/demo-sources.json`);
        }

        run('git', ['diff', '--quiet', 'HEAD', '--'], directory);

        if (install || !localSources.has(id)) {
            run(
                process.execPath,
                [corepack, 'pnpm', 'install', '--frozen-lockfile'],
                directory,
            );
        }

        run(process.execPath, [corepack, 'pnpm', 'build'], directory);
        run(process.execPath, [corepack, 'pnpm', 'build:native'], directory);

        for (const file of ['scene.js', 'scene.css']) {
            await access(join(directory, 'dist-native', file));
        }

        const destination = join(payload, id);

        await cp(join(directory, 'dist'), destination, { recursive: true });
        await cp(
            join(directory, 'dist-native'),
            join(destination, 'native', source.ref),
            { recursive: true },
        );
        log(
            `${id}: staged standalone page and native scene at ${source.ref.slice(0, 7)}`,
        );
    }

    manifest.files = await inventory(payload);
    await writeFile(
        join(payload, 'native-build.json'),
        JSON.stringify(manifest, null, 2) + '\n',
    );
    const target = join(root, 'site/public/demos');

    if (
        relative(root, target) !== join('site', 'public', 'demos') ||
        target.endsWith(sep)
    ) {
        throw new Error('Unexpected generated asset directory');
    }

    await rm(target, { recursive: true, force: true });
    await cp(payload, target, { recursive: true });
    log(
        `Demo assets ready: ${manifest.files.length} files; only static output is included.`,
    );
} finally {
    // This directory is owned by this invocation and was created by mkdtemp above.
    await rm(workspace, { recursive: true, force: true });
}
