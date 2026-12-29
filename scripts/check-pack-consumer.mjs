import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const temporaryDirectory = await mkdtemp(join(tmpdir(), 'forge-ecs-consumer-'));
const packageDirectory = join(temporaryDirectory, 'package');
const consumerDirectory = join(temporaryDirectory, 'consumer');

await mkdir(packageDirectory, { recursive: true });
await mkdir(consumerDirectory, { recursive: true });

await (async () => {
    try {
        const packageJson = JSON.parse(
            await readFile(join(root, 'package.json'), 'utf8'),
        );
        const pack = run('npm', [
            'pack',
            '--json',
            '--pack-destination',
            packageDirectory,
        ]);
        const packedFiles = JSON.parse(pack.stdout);
        const tarballPath = join(packageDirectory, packedFiles[0].filename);

        await writeFile(
            join(temporaryDirectory, 'package.json'),
            JSON.stringify({ private: true, type: 'module' }),
        );
        await writeFile(
            join(consumerDirectory, 'package.json'),
            JSON.stringify({ private: true, type: 'module' }),
        );
        await writeFile(
            join(consumerDirectory, 'consumer.mjs'),
            `import { component, createWorld } from '${packageJson.name}';\n` +
                'const position = component(() => ({ x: 0 }));\n' +
                'const world = createWorld();\n' +
                'world.types.component(position);\n' +
                'const entity = world.newEntity().set(position, { x: 3 });\n' +
                'if (entity.read(position).x !== 3) { throw new Error("Runtime package check failed"); }\n' +
                'world.dispose();\n',
        );
        await writeFile(
            join(consumerDirectory, 'consumer.ts'),
            `import { component, createWorld } from '${packageJson.name}';\n` +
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
            ['install', '--ignore-scripts', '--no-audit', '--no-fund', tarballPath],
            consumerDirectory,
        );
        run(
            process.execPath,
            [
                join(root, 'node_modules/@typescript/native/bin/tsc'),
                '-p',
                'tsconfig.json',
            ],
            consumerDirectory,
        );
        run(process.execPath, ['consumer.mjs'], consumerDirectory);
        console.log('Packed ESM runtime and declaration consumer checks passed.');
    } finally {
        await rm(temporaryDirectory, { recursive: true, force: true });
    }
})();

function run(command, arguments_, cwd = root) {
    const result = spawnSync(command, arguments_, {
        cwd,
        encoding: 'utf8',
        shell: command === 'npm' && process.platform === 'win32',
    });

    if (result.error) {
        throw result.error;
    }

    if (result.status !== 0) {
        throw new Error(
            `${command} ${arguments_.join(' ')} failed with ${result.status}\n` +
                `${result.stdout}\n${result.stderr}`,
        );
    }

    return result;
}
