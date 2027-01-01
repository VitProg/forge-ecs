# @forge-ecs/eslint-plugin

[Changelog](CHANGELOG.md)

ESLint rules for projects that use [ForgeECS](https://github.com/VitProg/forge-ecs). The plugin targets ESLint 10 flat config and supports JavaScript and TypeScript syntax through ESLint's parser interface.

## Install

```sh
pnpm add -D eslint @forge-ecs/eslint-plugin
```

For TypeScript, configure `typescript-eslint` as the parser in your flat config. The plugin does not replace your parser or type checker.

## Flat config

```js
import forgeEcs from '@forge-ecs/eslint-plugin';

export default [forgeEcs.configs.recommended];
```

To configure individual rules:

```js
import forgeEcs from '@forge-ecs/eslint-plugin';

export default [
    {
        plugins: { 'forge-ecs': forgeEcs },
        rules: {
            'forge-ecs/descriptor-name': 'error',
            'forge-ecs/no-structural-mutation-in-stable-query': 'error',
            'forge-ecs/no-world-reset-in-query': 'error',
            'forge-ecs/no-async-query-callback': 'error',
        },
    },
];
```

## Rules

- `descriptor-name` requires PascalCase `name` strings for `component`, `numericComponent`, and `tag` imported from `@forge-ecs/core`. Aliased named imports and namespace imports are supported.
- `no-structural-mutation-in-stable-query` reports recognized structural calls on the callback's entity parameter or a directly recognized world inside `forEachStable*` callbacks. Mutating component fields remains allowed.
- `no-world-reset-in-query` reports `reset`, `load`, or `dispose` on a recognized ForgeECS world inside a recognized query callback.
- `no-async-query-callback` reports async callbacks passed to recognized synchronous query iteration methods.

`recommended` enables these four rules as errors. `strict` currently has the same rules. A stricter nested-query rule is intentionally omitted because nested read-only traversal is valid and reliably identifying every mutation through captured values would require stronger analysis.

## Analysis limits

The plugin uses syntax and import/context checks, not a complete type-flow engine. It recognizes direct `createWorld()` bindings, parameters annotated with the imported ForgeECS `World` type, and simple world/query aliases declared at module scope. It does not prove that arbitrary helper calls, callbacks passed through other functions, class fields, or aliases created in nested scopes refer to a ForgeECS world or entity. Structural checks only inspect known receiver shapes, so indirect mutations may need the runtime guard as well. The runtime stable-query guard remains the authoritative protection.

The rules are intended as early feedback. They do not prove that borrowed query views never escape, and they do not model all effects of user-defined functions.
