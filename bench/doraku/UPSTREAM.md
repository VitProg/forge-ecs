# Ecs.CSharp.Benchmark contract and TypeScript adaptation

Reviewed on 2026-12-29 against [Doraku/Ecs.CSharp.Benchmark](https://github.com/Doraku/Ecs.CSharp.Benchmark) at commit [`e04b02726a8332015ee02efa8d1287cefe418c8a`](https://github.com/Doraku/Ecs.CSharp.Benchmark/tree/e04b02726a8332015ee02efa8d1287cefe418c8a). The source is licensed under [MIT No Attribution](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/LICENSE.md). The upstream set does not include StaticECS. Its C# and TypeScript adapters are added separately.

This is a map of upstream scenarios for reproducible adaptation. It does not claim that the new runner is BenchmarkDotNet or literally reproduces every framework-specific Doraku implementation.

## Seven scenarios

All seven classes specify `EntityCount = 100000`. Base C1/C2/C3 are separate structs with one `int Value`. Arithmetic and padding below follow the DefaultEcs implementation, where nonzero inputs are explicitly assigned.

| Scenario                                   | Creation and initial data                                                                    | Measured operation                                | EntityPadding |
| ------------------------------------------ | -------------------------------------------------------------------------------------------- | ------------------------------------------------- | ------------- |
| CreateEntityWithOneComponent               | New empty context before the measured iteration                                              | 100,000 × create entity + add default C1          | None          |
| CreateEntityWithTwoComponents              | Same                                                                                         | 100,000 × create entity + default C1, C2          | None          |
| CreateEntityWithThreeComponents            | Same                                                                                         | 100,000 × create entity + default C1, C2, C3      | None          |
| SystemWithOneComponent                     | N active entities with C1=0; p empty entities before each                                    | One pass over C1: `C1.Value++`                    | 0 and 10      |
| SystemWithTwoComponents                    | N active with C1=0, C2=1; before each, p entities have only C1 or only C2 by j%2 (default=0) | Query C1+C2: `C1.Value += C2.Value`               | 0 and 10      |
| SystemWithThreeComponents                  | N active with C1=0, C2=1, C3=1; padding by j%3 has only C1, C2, or C3 (default=0)            | Query C1+C2+C3: `C1.Value += C2.Value + C3.Value` | 0 and 10      |
| SystemWithTwoComponentsMultipleComposition | N entities with C1=0, C2=1, and exactly one extra marker from Padding1..4 by i%4             | Query C1+C2: `C1.Value += C2.Value`               | None          |

This gives **10 configurations** in total: three creation cases, six system cases with p=0/10, and one multiple-composition case. With padding=10, the system must update the same 100,000 active entities out of **1,100,000 total**, not 100,000 total. For multiple composition with N=100000, there are four compositions of 25,000 entities each. Partial padding components must not be changed by the system pass.

Primary sources:

- [Create1 definition](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/CreateEntityWithOneComponent/_CreateEntityWithOneComponent.cs), [DefaultEcs implementation](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/CreateEntityWithOneComponent/DefaultEcs.cs).
- [Create2 definition](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/CreateEntityWithTwoComponents/_CreateEntityWithTwoComponents.cs), [DefaultEcs](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/CreateEntityWithTwoComponents/DefaultEcs.cs).
- [Create3 definition](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/CreateEntityWithThreeComponents/_CreateEntityWithThreeComponents.cs), [DefaultEcs](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/CreateEntityWithThreeComponents/DefaultEcs.cs).
- [System1 definition](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/SystemWithOneComponent/_SystemWithOneComponent.cs), [DefaultEcs](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/SystemWithOneComponent/DefaultEcs.cs).
- [System2 definition](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/SystemWithTwoComponents/_SystemWithTwoComponents.cs), [DefaultEcs](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/SystemWithTwoComponents/DefaultEcs.cs).
- [System3 definition](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/SystemWithThreeComponents/_SystemWithThreeComponents.cs), [DefaultEcs](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/SystemWithThreeComponents/DefaultEcs.cs).
- [Multiple composition definition](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/SystemWithTwoComponentsMultipleComposition/_SystemWithTwoComponentsMultipleComposition.cs), [DefaultEcs](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/SystemWithTwoComponentsMultipleComposition/DefaultEcs.cs).
- [DefaultEcs component fields](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/Contexts/DefaultEcsBaseContext.cs).

## Timer boundaries and runner

Create classes use `[IterationSetup]` / `[IterationCleanup]`. A new context/world is created before an iteration and released after it. The measured region is the create loop, not world construction or disposal. Individual adapters may perform extra work inside the measured method. For example, Arch calls `world.Reserve(archetype, EntityCount)` directly before the create loop.

System classes use `[GlobalSetup]` / `[GlobalCleanup]`. The world, entities, query, and systems are created in advance. One measured invocation performs one full update. C1 values accumulate between invocations. The world is not recreated before every update.

The shared [Program.cs](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/Program.cs) runs BenchmarkDotNet with the seven-class list, sorts output by speed, and disables the optimizations validator. All classes use MemoryDiagnoser. Hardware cache-miss counters are added conditionally with `CHECK_CACHE_MISSES`. The historical `Benchmark.bat` builds Release with this define and runs the DefaultEcs category. That is not the only valid CLI filter for the runner.

A same-machine runner may use different warm-up/sample controls, but the report must state them separately. Creation requires fresh worlds per sample. System cases require the same number of updates and a checksum. Validate results outside the timed region. Keep arithmetic in the int32 range so JavaScript numbers and C# ints produce matching values.

## Important differences within upstream

The historical set does not always prepare data identically. A new comparison therefore needs the **normalized Doraku-inspired contract** in the table rather than silently porting every quirk to TypeScript:

1. [ArchBaseContext](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/Contexts/ArchBaseContext.cs) creates entities in an archetype without explicitly setting C2/C3=1. Their default Value remains 0. In [SystemWithTwoComponents/Arch.cs](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/SystemWithTwoComponents/Arch.cs), the context accepts the second parameter as `int _` and ignores padding. The README explicitly notes padding is excluded for archetype libraries. The new shared contract should set C2/C3=1 and use the same padding in every measured adapter.
2. [Frent System2](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/SystemWithTwoComponents/Frent.cs) creates empty padding, while DefaultEcs alternates partially matching components. The report must not describe these historical variants as the same composition.
3. [Frent multiple-composition](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/SystemWithTwoComponentsMultipleComposition/Frent.cs) chooses a marker using `entityCount % 4`, not `i % 4`. At N=100000, all entities get Padding1. The claimed four compositions are not actually present. Our adaptation needs four groups and count validation outside the timed region.
4. For comparison with single-threaded JavaScript, choose scalar/single-thread C# APIs. Explicit SIMD (`Vector256`, chunk SIMD), parallel jobs, and source-generated specialized variants should be separate categories. The overall-table leader using SIMD/multithreading is not an equivalent scalar baseline.
5. The TypeScript query contract includes snapshot candidates and liveness/filter rechecks. C# adapters may enumerate storage directly. Do not hide this TypeScript cost behind a manually extracted component array when measuring the actual public API.

## Versions and historical results

The [upstream csproj](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/Ecs.CSharp.Benchmark.csproj) targets net8.0 and pins BenchmarkDotNet.Diagnostics.Windows 0.13.12. For C# libraries in the local comparison, upstream pins **Arch 1.2.8.1-alpha** and **DefaultEcs 0.17.2**. It also pins Frent 0.4.0-beta, Friflo.Engine.ECS 3.6.0, fennecs 0.1.1-beta, HypEcs 1.2.1, Myriad.ECS 49.0.0, TinyEcs.Main 1.2.0, Leopotam.Ecs/EcsLite 1.0.1, RelEcs 1.5.1, Scellecs.Morpeh 2023.1.0, Svelto.ECS 3.3.2, Flecs.NET.Release 3.2.11, and MonoGame.Extended.Entities 3.8.0. These are versions pinned by this benchmark, not a recommendation to install the latest releases.

The [saved reports](https://github.com/Doraku/Ecs.CSharp.Benchmark/tree/e04b02726a8332015ee02efa8d1287cefe418c8a/results) list BenchmarkDotNet 0.13.12, Windows 11 build 26100.3194, **Intel Core i5-10505 3.20 GHz**, 6 physical / 12 logical cores, SDK 9.0.102, runtime **.NET 8.0.12**, and X64 RyuJIT AVX2. This is different hardware and a different runtime version from the project's current Windows machine.

Do not divide new TypeScript timings by these historical C# numbers and present the result as an established speed ratio. That requires rerunning C# adapters on the same machine, with normalized data and identical timer boundaries. Upstream numbers may be shown only in a separate reference table that clearly states the other hardware and methodology.

MemoryDiagnoser `Allocated` measures .NET managed allocations. It is not equivalent to retained heap, RSS, or total native memory. TypeScript retained-heap deltas, V8 sampling estimates, and .NET allocated bytes must be labeled separately. Do not merge memory columns across runtimes under a shared “Allocated” heading without a comparable methodology. Microbenchmarks do not model a complete game frame with physics and rendering.
