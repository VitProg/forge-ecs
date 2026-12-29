# Installation and Setup

[Full guide](index.md) · API **0.5.0**

ForgeECS is an ESM package named `@forge-ecs/core` with TypeScript declarations. It works in Node.js and in browser applications that use a bundler. The package does not create a window, renderer, or game loop.

## Install in an application

Install the published core package:

```sh
pnpm add @forge-ecs/core
```

```sh
npm install @forge-ecs/core
```

Import from `@forge-ecs/core`. For Node.js, set `module` and `moduleResolution` to `NodeNext`. In a browser, use the application's ESM bundler. There is no CommonJS entry point.

## TypeScript application settings

```json
{
    "compilerOptions": {
        "target": "ES2022",
        "module": "NodeNext",
        "moduleResolution": "NodeNext",
        "strict": true,
        "noUncheckedIndexedAccess": true,
        "exactOptionalPropertyTypes": true
    }
}
```

These settings preserve checks for component shape and potentially missing records. For a different environment, choose `module`/`moduleResolution` according to its bundler. API types do not change.

## Runtime

The package supports Node.js 22 and newer. For a browser, use the application's ESM bundler. See [descriptors and type inference](04-descriptors-and-types.md) for more about components and type inference.

---

[← Core concepts](01-concepts.md) · [Contents](index.md) · [First working example →](03-quick-start.md)
