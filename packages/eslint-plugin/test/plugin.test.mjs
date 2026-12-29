import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import plugin from '../index.mjs';

const tester = new RuleTester({
    languageOptions: {
        parser: tseslint.parser,
        ecmaVersion: 'latest',
        sourceType: 'module',
    },
});

tester.run('descriptor-name', plugin.rules['descriptor-name'], {
    valid: [
        "import { component as makeComponent, numericComponent, tag } from '@forge-ecs/core'; const Position = makeComponent(() => ({ name: 'player' }), { name: 'debug_name' }); const Velocity = numericComponent({ x: 'f32' }, { name: 'velocity_debug' }); const PlayerTag = tag({ name: 'player_tag' });",
        "import * as ecs from '@forge-ecs/core'; const Position = ecs.component(() => ({}), { name: 'lowercase_debug_label' });",
        "const component = (factory, options) => options; const local_name = component(() => ({}), { name: 'local_name' });",
        "import { component } from './other.js'; const local_name = component(() => ({}), { name: 'lowercase' });",
    ],
    invalid: [
        {
            code: "import { component as makeComponent } from '@forge-ecs/core'; const position = makeComponent(() => ({}));",
            errors: [{ messageId: 'pascal' }],
        },
        {
            code: "import * as ecs from '@forge-ecs/core'; const playerTag = ecs.tag();",
            errors: [{ messageId: 'pascal' }],
        },
        {
            code: "import { numericComponent as makeNumeric } from '@forge-ecs/core'; const velocity = makeNumeric({ x: 'f32' });",
            errors: [{ messageId: 'pascal' }],
        },
    ],
});
tester.run(
    'no-structural-mutation-in-stable-query',
    plugin.rules['no-structural-mutation-in-stable-query'],
    {
        valid: [
            "import { all, createWorld } from '@forge-ecs/core'; const ecs = createWorld(); const q = ecs.query(all(Position)); q.forEachStable(() => { q.forEach((other) => { other.ref(Position).x += 1; }); });",
            "import { all, createWorld } from '@forge-ecs/core'; const ecs = createWorld(); const q = ecs.query(all(Position)); q.forEachStable(() => { q.forEach((other) => { other.read(Position).x; }); });",
            "import { createWorld } from '@forge-ecs/core'; const world = createWorld(); const q = world.query(); q.forEachStable(() => { console.log('ok'); const values = []; values.push(1); const map = new Map(); map.set('k', 1); map.delete('k'); });",
            "import { createWorld } from '@forge-ecs/core'; const world = createWorld(); const q = world.query(); q.forEach((entity) => { entity.destroy(); });",
        ],
        invalid: [
            {
                code: "import { createWorld } from '@forge-ecs/core'; const world = createWorld(); const q = world.query(); q.forEachStable((entity) => { entity.destroy(); });",
                errors: [{ messageId: 'structural' }],
            },
            {
                code: "import { createWorld } from '@forge-ecs/core'; const world = createWorld(); const q = world.query(); q.forEachStable((entity) => { world.newEntity(); });",
                errors: [{ messageId: 'structural' }],
            },
            {
                code: "import { createWorld } from '@forge-ecs/core'; const world = createWorld(); const q = world.query(); q.forEachStableEntityComponents((entity, position) => { entity.delete(Position); position.x++; });",
                errors: [{ messageId: 'structural' }],
            },
            {
                code: "import type { World as EcsWorld } from '@forge-ecs/core'; function update(world: EcsWorld) { world.query().forEachStable((entity) => { entity.destroy(); }); }",
                errors: [{ messageId: 'structural' }],
            },
            {
                code: "import { all, createWorld } from '@forge-ecs/core'; const ecs = createWorld(); const q = ecs.query(all(Position)); q.forEachStable(() => { q.forEach((other) => { other.destroy(); }); });",
                errors: [{ messageId: 'structural' }],
            },
        ],
    },
);

tester.run('no-world-reset-in-query', plugin.rules['no-world-reset-in-query'], {
    valid: [
        "import { createWorld } from '@forge-ecs/core'; const world = createWorld(); world.query().forEach((entity) => { console.log(entity.id); });",
        "import { createWorld } from '@forge-ecs/core'; const world = createWorld(); const list = []; list.forEach(() => list.splice(0)); list.load();",
    ],
    invalid: [
        {
            code: "import { createWorld } from '@forge-ecs/core'; const world = createWorld(); world.query().forEach((entity) => { world.reset(); });",
            errors: [{ messageId: 'reset' }],
        },
        {
            code: "import { createWorld } from '@forge-ecs/core'; const world = createWorld(); const query = world.query(); query.forEachStable(() => { world.load('{}'); });",
            errors: [{ messageId: 'reset' }],
        },
        {
            code: "import type { World } from '@forge-ecs/core'; function update(world: World) { world.query().forEach(() => { world.dispose(); }); }",
            errors: [{ messageId: 'reset' }],
        },
    ],
});

tester.run('no-async-query-callback', plugin.rules['no-async-query-callback'], {
    valid: [
        "import { createWorld } from '@forge-ecs/core'; const world = createWorld(); world.query().forEach((entity) => { entity.id; });",
        'const list = []; list.forEach(async () => await Promise.resolve());',
    ],
    invalid: [
        {
            code: "import { createWorld } from '@forge-ecs/core'; const world = createWorld(); world.query().forEach(async (entity) => { await save(entity); });",
            errors: [{ messageId: 'async' }],
        },
    ],
});
