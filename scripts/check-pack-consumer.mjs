import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const packageDirectory = await mkdtemp(join(tmpdir(), 'forge-ecs-packages-'));
const consumerDirectory = join(packageDirectory, 'consumer');
const examplesDirectory = join(root, 'examples');

await mkdir(consumerDirectory, { recursive: true });

try {
    const coreTarball = packWithNpm(root);
    const pluginTarball = packWithNpm(join(root, 'packages', 'eslint-plugin'));
    const examplesTarball = await packWithPnpm(examplesDirectory);

    await writeFile(
        join(consumerDirectory, 'package.json'),
        JSON.stringify({ private: true, type: 'module' }),
    );
    await writeFile(
        join(consumerDirectory, 'consumer.mjs'),
        `import { component, createWorld } from '@forge-ecs/core';\n` +
            `import plugin from '@forge-ecs/eslint-plugin';\n` +
            'const position = component(() => ({ x: 0 }));\n' +
            'const world = createWorld();\n' +
            'world.types.component(position);\n' +
            'const entity = world.newEntity().set(position, { x: 3 });\n' +
            'if (entity.read(position).x !== 3) { throw new Error("Core runtime package check failed"); }\n' +
            'if (!plugin.configs.recommended.rules["forge-ecs/descriptor-name"]) { throw new Error("ESLint plugin package check failed"); }\n' +
            'world.dispose();\n',
    );
    await writeFile(
        join(consumerDirectory, 'consumer.ts'),
        `import { component, createWorld } from '@forge-ecs/core';\n` +
            'const position = component(() => ({ x: 0 }));\n' +
            'const world = createWorld();\n' +
            'world.types.component(position);\n' +
            'const entity = world.newEntity().set(position, { x: 3 });\n' +
            'const x: number = entity.read(position).x;\n' +
            'world.dispose();\n' +
            'void x;\n',
    );
    await writeFile(
        join(consumerDirectory, 'tsconfig.json'),
        JSON.stringify({
            compilerOptions: {
                module: 'NodeNext',
                moduleResolution: 'NodeNext',
                target: 'ES2022',
                strict: true,
                skipLibCheck: true,
                noEmit: true,
            },
            include: ['consumer.ts'],
        }),
    );

    run(
        'npm',
        [
            'install',
            '--ignore-scripts',
            '--legacy-peer-deps',
            '--no-audit',
            '--no-fund',
            coreTarball,
            pluginTarball,
            examplesTarball,
        ],
        consumerDirectory,
    );
    run(
        process.execPath,
        [
            join(root, 'node_modules', '@typescript', 'native', 'bin', 'tsc'),
            '-p',
            'tsconfig.json',
        ],
        consumerDirectory,
    );
    run(process.execPath, ['consumer.mjs'], consumerDirectory);

    const cliPath = join(
        consumerDirectory,
        'node_modules',
        '@forge-ecs',
        'examples',
        'bin',
        'forge-ecs-examples.mjs',
    );
    const listing = run(process.execPath, [cliPath, '--list'], consumerDirectory);
    const slugs = listing.stdout.trim()
        .split(/\r?\n/);

    if (slugs.length !== 17) {
        throw new Error(`Expected 17 installed examples, found ${slugs.length}`);
    }

    run(process.execPath, [cliPath, 'queries'], consumerDirectory);
    console.log(
        'Packed core, ESLint plugin, examples CLI, and TypeScript consumer checks passed.',
    );
} finally {
    await rm(packageDirectory, { recursive: true, force: true });
}

function packWithNpm(cwd) {
    const result = run(
        'npm',
        ['pack', '--json', '--pack-destination', packageDirectory],
        cwd,
    );
    const [packed] = JSON.parse(result.stdout);

    if (!packed?.filename) {
        throw new Error(`npm pack did not return a tarball for ${cwd}`);
    }

    return join(packageDirectory, packed.filename);
}

async function packWithPnpm(cwd) {
    const before = new Set(
        (await readdir(packageDirectory)).filter((name) => {
            return name.endsWith('.tgz');
        }),
    );

    run('pnpm', ['pack', '--pack-destination', packageDirectory], cwd);
    const names = await readdir(packageDirectory);
    const filename = names.find((name) => {
        return name.endsWith('.tgz') && !before.has(name);
    });

    if (!filename) {
        throw new Error('pnpm pack did not create an examples tarball');
    }

    return join(packageDirectory, filename);
}

function run(command, args, cwd = root) {
    const result = spawnSync(command, args, {
        cwd,
        encoding: 'utf8',
        shell: process.platform === 'win32' && ['npm', 'pnpm'].includes(command),
    });

    if (result.error) {
        throw result.error;
    }

    if (result.status !== 0) {
        throw new Error(
            `${command} ${args.join(' ')} failed with ${result.status}\n` +
                `${result.stdout}\n${result.stderr}`,
        );
    }

    return result;
}
