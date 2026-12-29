# Contributing

## Requirements

- Node.js 22 or newer
- pnpm 12.31.0, available through `corepack pnpm`
- TypeScript 7.1.2 is installed by the project dependencies

## Checks

Run commands from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm test
pnpm docs:check
pnpm docs:links
pnpm lint
pnpm format:check
```

`build` creates ESM output and declarations in `dist`. `typecheck` checks the source, declarations, and consumer-facing types. `test` runs the unit suite. `docs:check` validates and runs the examples in the guide. `docs:links` checks local Markdown links and anchors. `lint` checks the source and code examples, while `format:check` verifies formatting without changing files.

Benchmark commands are separate from the standard checks. See [the benchmark guide](bench/optimization/README.ru.md) for the optional Node, Chromium, and C# workflows.
