# C# comparison harness

A separate .NET 8 Release runner executes real StaticECS 2.2.9, Arch 1.2.8.1-alpha, and DefaultEcs 0.17.2. This is a **custom Stopwatch harness, not BenchmarkDotNet**. It implements seven normalized Doraku scenarios expanded into ten parameter sets on the same Windows machine used for Node/Chromium. It does not substitute results from somebody else's README.

## Build

From the standalone repository root, specify the `Src` directory from separately obtained and authorized StaticECS 2.2.9 at commit `5f89bb6485c952ac702c89f4ac5a891971fb8cb6`:

```powershell
dotnet restore bench/doraku/csharp/DorakuComparison.csproj --locked-mode -p:StaticEcsSource=C:/path/to/StaticEcs/Src
dotnet build bench/doraku/csharp/DorakuComparison.csproj -c Release --no-restore -p:StaticEcsSource=C:/path/to/StaticEcs/Src
dotnet bench/doraku/csharp/bin/Release/net8.0/DorakuComparison.dll --output bench/doraku/results-csharp-win32.json
```

The runner uses .NET 8 runtime and an SDK that can build `net8.0`. The verification machine has SDK 9.0.103 and runtime 8.0.13. Arch/DefaultEcs NuGet packages are pinned to the same versions as upstream SHA `e04b02726a8332015ee02efa8d1287cefe418c8a`. Committed `packages.lock.json` files for both projects pin direct and transitive dependencies. `restore --locked-mode` checks them before the build.

The runner and adapters are in this repository. StaticECS 2.2.9 source is not stored here. `StaticEcsSource` is a separate library project that compiles the external `Src` directory with Nullable disabled and Release/Optimize enabled, without DEBUG or FFS_ECS_ENABLE_DEBUG. FFS.StaticPack is pinned to 1.2.6. Unity is unnecessary when an external source path is supplied explicitly. Regular ForgeECS installation, tests, and CI do not run this benchmark.

There is no automatic path to the Unity `Library/PackageCache`. To run, separately provide an authorized source path at the specified commit:

```powershell
dotnet restore bench/doraku/csharp/DorakuComparison.csproj --locked-mode -p:StaticEcsSource=C:/path/to/StaticEcs/Src
dotnet build bench/doraku/csharp/DorakuComparison.csproj -c Release --no-restore -p:StaticEcsSource=C:/path/to/StaticEcs/Src
```

Unity is not needed when the source is specified explicitly. If the required source path is missing, the build fails before compilation. The runner does not substitute another 2.2.9 NuGet release.

## Parameters and units

Defaults: `--entities 100000 --warmup 10 --iterations 20 --samples 5 --creation-warmup 2`. For a smoke run, use `--entities 100 --warmup 2 --iterations 3 --samples 2`. `--framework StaticECS|Arch|DefaultEcs` and `--scenario` with an exact upstream name limit the run. Run full measurements for different runtimes sequentially, without parallel builds or other benchmarks.

- Systems: one independent fixture per sample, ten warm-up passes, and twenty measured passes. A forced GC runs before each fixture and after the suite, outside the timer.
- Creation: two separate warm-up worlds and five measured fresh worlds. One measured pass creates N entities with 1/2/3 default components. Boot, type registration, cleanup, and validation are outside the timer. The entity tracking array is populated only after measurement. Arch Reserve is included in timed creation, as upstream does.
- `samples[].totalElapsedMs` is the whole measured batch. `elapsedMs = totalElapsedMs / iterationsPerSample`. `meanMs`, `medianMs`, and sample `stdDevMs` describe one pass. `nsPerEntity` is computed from medianMs and N active entities, not from totals that include padding.
- `allocatedBytes` is the per-pass delta from `GC.GetAllocatedBytesForCurrentThread()`. `totalAllocatedBytes` covers the full batch. These are .NET managed allocated bytes, not retained heap or native memory. JavaScript memory should not be directly compared with this value without a separate methodology.

All adapters validate actual entity count, every C1/C2/C3 value, untouched padding, and matching checksums outside the timer. Creation also validates entity-handle uniqueness. In MultipleComposition, exactly one empty **component**, not a tag, is assigned by i%4. Validation checks all four presences for each object.

Arch uses scalar `InlineQuery<IForEach<...>>`, StaticECS uses `Query<All<...>>().Entities()` foreach, and DefaultEcs uses scalar EntitySet iteration. SIMD, parallel workers, and source-generated DefaultEcs systems are not part of this comparison. C2/C3=1 and actual padding=10 are normalized across adapters, although upstream Arch ignored padding and left C2/C3 at zero. The comparison therefore reproduces the workload rather than copying old adapters and their errors byte for byte.
