# ESLint rules for ForgeECS

[← User guide](index.md)

Static checks can catch several mistakes in ForgeECS code before a program runs. `eslint-plugin-forge-ecs` targets ESLint 10 flat config and checks JavaScript and TypeScript syntax. It complements TypeScript and ForgeECS runtime guards. It does not replace either one.

## Availability and setup

The plugin package is not published to npm yet. The `eslint-plugin-forge-ecs` dependency command will not resolve until the first publication. In this repository, import the local plugin from the root `eslint.config.mjs`:

```sh
pnpm add -D eslint@^10 typescript-eslint
```

```js
import tseslint from 'typescript-eslint';
import forgeEcs from './packages/eslint-plugin/index.mjs';

export default [
    {
        files: ['**/*.{ts,tsx}'],
        languageOptions: {
            parser: tseslint.parser,
        },
    },
    forgeEcs.configs.recommended,
];
```

After the plugin is published, install it with `pnpm add -D eslint eslint-plugin-forge-ecs` and change the import to `import forgeEcs from 'eslint-plugin-forge-ecs';`. JavaScript can use ESLint's default parser. For TypeScript, configure `typescript-eslint` as the parser as shown above.

Both `recommended` and `strict` currently enable the same four rules as errors. The preset does not turn off ForgeECS runtime guards.

## Rules

### `forge-ecs/descriptor-name`

Component and tag descriptor variables should use PascalCase so they read as types in query and entity code. The rule checks calls to `component`, `numericComponent`, and `tag` imported from `forge-ecs`, including aliased and namespace imports. It checks the variable identifier, not the descriptor's optional `name` string or component data fields.

```ts
import { component, tag } from 'forge-ecs';

const Position = component(
    () => {
        return { x: 0, y: 0 };
    },
    { name: 'position' },
);
const Selected = tag({ name: 'selected' });

// Reported because the descriptor variable is lowercase.
// eslint-disable-next-line forge-ecs/descriptor-name
const velocity = component(() => {
    return { x: 0, y: 0 };
});
```

### `forge-ecs/no-structural-mutation-in-stable-query`

A stable query callback protects its current traversal from structural changes. The rule reports recognized structural operations on the callback's entity parameter or a recognized world, including `destroy`, `delete`, `set`, `add`, `newEntity`, and related batch/copy/link methods. Updating a component field is allowed.

```ts
import { all, component, createWorld } from 'forge-ecs';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const ecs = createWorld();
const query = ecs.query(all(Position));

query.forEachStable((entity) => {
    entity.ref(Position).x += 1; // Allowed. This changes component data.
    entity.destroy(); // Reported. This changes world structure.
});
```

Nested read-only traversal is allowed. A structural operation on the inner entity is still reported while an outer stable callback is active.

```ts
query.forEachStable(() => {
    query.forEach((other) => {
        other.read(Position).x; // Allowed.
        other.destroy(); // Reported.
    });
});
```

### `forge-ecs/no-world-reset-in-query`

Resetting, loading, or disposing a recognized world during a query callback can invalidate the active traversal. Move the world operation after the callback.

```ts
query.forEach((entity) => {
    console.log(entity.id);
    ecs.reset(); // Reported.
});

// Reset after iteration has finished.
ecs.reset();
```

### `forge-ecs/no-async-query-callback`

ForgeECS query iteration is synchronous. It does not wait for a promise returned by an `async` callback, so work after `await` can outlive the traversal.

```ts
query.forEach(async (entity) => {
    await saveEntity(entity); // Reported: the query does not await this callback.
});
```

Collect the values needed by asynchronous work during iteration, then process them after the query completes.

```ts
const entityIds: number[] = [];

query.forEach((entity) => {
    entityIds.push(entity.id);
});

await Promise.all(
    entityIds.map((id) => {
        return saveEntity(id);
    }),
);
```

## Analysis boundaries

The plugin uses syntax, import, and callback-context checks. It is not a full type-flow or effect analysis. It recognizes direct `createWorld()` bindings, imported ForgeECS `World` parameter types, and simple module-scope world/query aliases. Query callbacks must be a direct arrow function or function expression on a recognized query receiver.

A local object's ordinary `set()` or `delete()` is not reported just because the method name matches a ForgeECS operation. Structural checks focus on recognized world receivers and entity callback parameters. At the same time, indirect mutations hidden in helpers, callbacks forwarded through other functions, class fields, or nested aliases can be missed. The rule does not auto-fix names and does not prove that query views never escape. Keep runtime guards enabled and use them as the final protection for query traversal.
