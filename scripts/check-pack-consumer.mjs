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
    const utilityAiTarball = packWithNpm(join(root, 'packages', 'utility-ai'));
    const spatialTarball = await packWithPnpm(join(root, 'packages', 'spatial'));
    const movementTarball = await packWithPnpm(join(root, 'packages', 'movement'));
    const pathFollowingTarball = await packWithPnpm(
        join(root, 'packages', 'path-following'),
    );
    const crowdTarball = await packWithPnpm(join(root, 'packages', 'crowd'));
    const pixiTarball = await packWithPnpm(join(root, 'packages', 'pixi'));
    const pixi3DTarball = await packWithPnpm(join(root, 'packages', 'pixi-3d'));
    const ikTarball = await packWithPnpm(join(root, 'packages', 'ik'));
    const examplesTarball = await packWithPnpm(examplesDirectory);

    await writeFile(
        join(consumerDirectory, 'package.json'),
        JSON.stringify({ private: true, type: 'module' }),
    );
    await writeFile(
        join(consumerDirectory, 'consumer.mjs'),
        `import { component, createWorld, tag } from '@forge-ecs/core';
import { createChain2D } from '@forge-ecs/ik';
import { createSpatialIndex } from '@forge-ecs/spatial';
import plugin from '@forge-ecs/eslint-plugin';
import {
    createUtilityAI,
    defineUtilityAction,
    defineUtilityChannel,
    defineUtilityDomain,
} from '@forge-ecs/utility-ai';

const Position = component(() => {
    return {
        x: 0,
        y: 0,
    };
});
const Hostile = tag({ name: 'Hostile' });
const chain = createChain2D({
    base: { x: 0, y: 0 },
    baseDirection: { x: 1, y: 0 },
    segments: [
        { length: 1, minAngle: -Math.PI, maxAngle: Math.PI },
        { length: 1, minAngle: -Math.PI, maxAngle: Math.PI },
    ],
});
const world = createWorld();
world.types
    .component(Position)
    .tag(Hostile);
const spatial = createSpatialIndex(world, {
    position: Position,
    readPosition(position) {
        return {
            x: position.x,
            y: position.y,
        };
    },
    cellSize: 4,
});
const Patrol = defineUtilityAction({
    name: 'Patrol',
    score: () => {
        return 1;
    },
    update({ entity }) {
        entity.ref(Position).x += 1;
    },
});
const Movement = defineUtilityChannel({ actions: [Patrol] });
const Domain = defineUtilityDomain({ channels: [Movement] });
const utilityAi = createUtilityAI(world, Domain);
world.initialize();
const entity = world
    .newEntity()
    .set(Position, { x: 3, y: 0 })
    .setTag(Hostile);
utilityAi.add(entity);
world.update(1 / 60);

if (entity.read(Position).x !== 4) {
    throw new Error('Utility AI runtime package check failed');
}
if (utilityAi.getSnapshot(entity)?.channels[0]?.active?.action !== Patrol) {
    throw new Error('Utility AI selection check failed');
}
spatial.update(entity);
if (spatial.queryRadius({ x: 4, y: 0 }, 0, { allTags: [Hostile] })[0] !== entity) {
    throw new Error('Spatial package check failed');
}
const ikResult = chain.solve({ x: 1, y: 1 });
if (!ikResult.reached) {
    throw new Error('IK package check failed');
}
if (!plugin.configs.recommended.rules['forge-ecs/descriptor-name']) {
    throw new Error('ESLint plugin package check failed');
}

utilityAi.dispose();
spatial.dispose();
world.dispose();
`,
    );
    await writeFile(
        join(consumerDirectory, 'feature-consumer.mjs'),
        await readFile(
            join(root, 'scripts', 'pack-consumer', 'feature-consumer.mjs'),
            'utf8',
        ),
    );
    await writeFile(
        join(consumerDirectory, 'consumer.ts'),
        `import { component, createWorld, tag } from '@forge-ecs/core';
import { createChain2D } from '@forge-ecs/ik';
import { createSpatialIndex } from '@forge-ecs/spatial';
import {
    createUtilityAI,
    defineUtilityAction,
    defineUtilityChannel,
    defineUtilityDomain,
} from '@forge-ecs/utility-ai';

const Position = component(() => {
    return {
        x: 0,
        y: 0,
    };
});
const Hostile = tag({ name: 'Hostile' });
const chain = createChain2D({
    base: { x: 0, y: 0 },
    baseDirection: { x: 1, y: 0 },
    segments: [
        { length: 1, minAngle: -Math.PI, maxAngle: Math.PI },
        { length: 1, minAngle: -Math.PI, maxAngle: Math.PI },
    ],
});
const world = createWorld();
world.types
    .component(Position)
    .tag(Hostile);
const spatial = createSpatialIndex(world, {
    position: Position,
    readPosition(position) {
        return {
            x: position.x,
            y: position.y,
        };
    },
    cellSize: 4,
});
const Patrol = defineUtilityAction({
    name: 'Patrol',
    score: (context) => {
        return context.dtSeconds > 0 ? 1 : 0;
    },
    createState: () => {
        return { elapsed: 0 };
    },
    update(context, state) {
        state.elapsed += context.dtSeconds;
        context.entity.ref(Position).x += 1;
    },
});
const Movement = defineUtilityChannel({ actions: [Patrol] });
const Domain = defineUtilityDomain({ channels: [Movement] });
const utilityAi = createUtilityAI(world, Domain);
world.initialize();
const entity = world
    .newEntity()
    .set(Position, { x: 3, y: 0 })
    .setTag(Hostile);
utilityAi.add(entity);
world.update(1 / 60);

const ikResult = chain.solve({ x: 1, y: 1 });
const ikReached: boolean = ikResult.reached;
void ikReached;
const x: number = entity.read(Position).x;
spatial.update(entity);
const nearby = spatial.queryRadius({ x: x, y: 0 }, 0, { allTags: [Hostile] });
if (nearby[0] !== entity) {
    throw new Error('Packed spatial type check failed');
}
const selected: boolean = utilityAi.getSnapshot(entity)?.channels[0]?.active?.action === Patrol;
void selected;

utilityAi.dispose();
spatial.dispose();
world.dispose();
void x;
`,
    );
    await writeFile(
        join(consumerDirectory, 'feature-consumer.ts'),
        await readFile(
            join(root, 'scripts', 'pack-consumer', 'feature-consumer.ts'),
            'utf8',
        ),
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
            include: ['consumer.ts', 'feature-consumer.ts'],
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
            utilityAiTarball,
            spatialTarball,
            movementTarball,
            pathFollowingTarball,
            crowdTarball,
            pixiTarball,
            pixi3DTarball,
            ikTarball,
            examplesTarball,
            'pixi.js@8.24.0',
            '@pixi/3d@0.2.1',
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
    run(process.execPath, ['feature-consumer.mjs'], consumerDirectory);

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
        'Packed core, plugin, Utility AI, Spatial, Movement, Path Following, Crowd, Pixi, Pixi 3D, IK, examples CLI, and TypeScript consumer checks passed.',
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

    run('corepack', ['pnpm', 'pack', '--pack-destination', packageDirectory], cwd);
    const names = await readdir(packageDirectory);
    const filename = names.find((name) => {
        return name.endsWith('.tgz') && !before.has(name);
    });

    if (!filename) {
        throw new Error('pnpm pack did not create a tarball.');
    }

    return join(packageDirectory, filename);
}

function run(command, args, cwd = root) {
    const result = spawnSync(command, args, {
        cwd,
        encoding: 'utf8',
        shell:
            process.platform === 'win32' && ['corepack', 'npm', 'pnpm'].includes(command),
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
