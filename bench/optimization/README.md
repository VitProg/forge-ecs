# Running ForgeECS benchmarks

Results, methodology, C# comparisons, and API selection guidance are maintained in the single [chapter 24 of the full guide](../../docs/en/24-benchmarks.md). This file only describes how to run the harness.

## Full refresh

The C# adapter comparison is optional. Refreshing the C# reference requires separately obtained and authorized StaticECS 2.2.9 source. See the `-p:StaticEcsSource=...` build command in the [C# adapters README](../doraku/csharp/README.md). Regular Node/Chromium runs do not require .NET or a Unity checkout. Browser runs require Google Chrome.

```powershell
pnpm build
node bench/optimization/smoke.mjs
dotnet build bench/doraku/csharp/DorakuComparison.csproj -c Release --no-restore -p:StaticEcsSource=C:/path/to/StaticEcs/Src
pnpm bench:refresh
```

The runner executes C#, all 17 Node.js modes, all 17 Chromium modes, membership churn, and additional mixed-workload/memory suites sequentially. Do not run builds, tests, a profiler, or other benchmarks at the same time. Raw JSON is saved under `bench`; status is stored under `.profiles`. Required GC flags are set automatically.

After all suites finish:

```powershell
pnpm docs:check
pnpm docs:report
pnpm docs:links
```

Old baseline files retain their own dates and versions and are not included in the current results tables.

## Single mode

```powershell
node --expose-gc bench/optimization/run.mjs --mode entity-components --output bench/optimization/results-node-entity-components.json
node --expose-gc bench/optimization/churn.mjs --output bench/optimization/results-churn-node.json
```

The complete mode list is exported as `executionModes` from `scenarios.ts`. For a manual browser run, use `node bench/serve.mjs` and open `/bench/optimization/index.html?mode=columns`. Use a separate Chrome profile and the `--js-flags=--expose-gc` flag. Do not use `virtual-time-budget`.

## CPU sampling

```powershell
node --expose-gc bench/optimization/profile.mjs --mode entity --iterations 500 --output .profiles/query-entity.cpuprofile
node --expose-gc bench/optimization/profile.mjs --mode columns --iterations 10000 --output .profiles/query-columns.cpuprofile
```

The profiler runs after setup/warmup and before validation/cleanup. Supported modes are `entity`, `components`, `stable`, and `columns`. Parameters include `--entities`, `--warmup`, `--iterations`, and `--output`. A `.summary.json` file is saved next to each `.cpuprofile`. Profile separately after regular timing suites. Its wall time is not used for speed comparisons. JIT inlining affects attribution, and sampling does not measure exact allocated bytes.
