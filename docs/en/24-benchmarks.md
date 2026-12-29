# ForgeECS 0.4.0 — tests, API, and performance

The [ForgeECS package](https://github.com/VitProg/forge-ecs/blob/main/package.json) is version **0.4.0**. The functional suite passed **141/141** tests with 0 errors. Example checks: **87/87**. This is the single current results section. Raw data remains in [benchmark JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/).

## Summary

For component records, use `query.forEachComponents`, or `query.forEachStableComponents` when the iteration composition must remain fixed. Entity callbacks are useful when a handler needs the Entity API. `query.forEachEntityComponents` combines Entity and typed component arguments for simultaneous access to GIDs, relations, and fields. `query.iterateComponents()` supports direct `for…of` over tuples. Measure it with representative loop work. For dense numeric arithmetic, compare callback APIs with `query.forEachColumns`. The `numericComponent` facade checks lifetime and domain on every access, so the object API has a measurable cost.

Across the seven system cases, Node `columns` is faster than C# StaticECS in 7/7 and slower in 0/7. In Chromium it is faster in 7/7 and slower in 0/7. Arch is faster than ForgeECS `columns` in 7/7 Node cases and 7/7 Chromium cases. DefaultEcs is faster than `columns` in 0/7 Node cases and 0/7 Chromium cases. These results cover specific adapters and identical scenarios. They do not establish that one language is superior.

## Measured API matrix

Mode labels in the tables match the CLI and raw data. Each mode has 10 cases: three creation cases, six padded/regular system cases, and one multiple-composition system case. Node and Chromium were measured separately.

| mode                               | Public API                                                 | Contract and purpose                                    |
| ---------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------- |
| `entity`                           | `query.forEach`                                            | Entity callback, snapshot candidates, and live rechecks |
| `stable-entity`                    | `query.forEachStable`                                      | Entity callback with structural changes forbidden       |
| `components`                       | `query.forEachComponents`                                  | Callback with typed component records                   |
| `stable`                           | `query.forEachStableComponents`                            | Typed records with a structural guard                   |
| `numeric-entity`                   | `numericComponent` + `query.forEach`                       | Entity API and checked numeric views                    |
| `numeric-stable-entity`            | `numericComponent` + `query.forEachStable`                 | Entity API and views under a guard                      |
| `numeric-components`               | `numericComponent` + `query.forEachComponents`             | Typed numeric records with snapshot semantics           |
| `numeric-stable`                   | `numericComponent` + `query.forEachStableComponents`       | Typed numeric records with a structural guard           |
| `columns`                          | `query.forEachColumns`                                     | IDs and typed columns in a borrowed callback            |
| `entity-components`                | `query.forEachEntityComponents`                            | Entity with component arguments                         |
| `stable-entity-components`         | `query.forEachStableEntityComponents`                      | Entity and components under a structural guard          |
| `numeric-entity-components`        | `numericComponent` + `query.forEachEntityComponents`       | Entity and checked numeric views                        |
| `numeric-stable-entity-components` | `numericComponent` + `query.forEachStableEntityComponents` | Entity/views under a structural guard                   |
| `iterator`                         | `for (const entity of query)`                              | Entity iteration with snapshot semantics                |
| `iterator-components`              | `for (const tuple of query.iterateComponents())`           | Component tuple iterator                                |
| `numeric-iterator`                 | `numericComponent` + Entity iterator                       | Numeric component access through Entity                 |
| `numeric-iterator-components`      | `numericComponent` + `query.iterateComponents()`           | Numeric component tuple iterator                        |

Each mode has ten cases: three creation cases, six padded/regular system cases, and one multiple-composition system case. Node and Chromium were measured separately. The result tables below are grouped by callback API and iterators.

## Node — all 17 modes

Median milliseconds per system pass or for creating 100,000 entities. Creation rows call Entity.add for all object/facade/iterator modes. `numericComponent` adds a checked view. `columns` calls Entity.ensure. Iteration does not run in creation cases, so creation does not include iterator/tuple cost.

### Object callbacks

| Scenario                              | Padding | query.forEach — Entity | query.forEachStable — Entity | query.forEachComponents | query.forEachStableComponents | query.forEachEntityComponents | query.forEachStableEntityComponents |
| ------------------------------------- | ------: | ---------------------: | ---------------------------: | ----------------------: | ----------------------------: | ----------------------------: | ----------------------------------: |
| Create / 1 component                  |       0 |                  9.470 |                        9.018 |                   8.868 |                         9.239 |                         9.016 |                               9.047 |
| Create / 2 components                 |       0 |                 14.641 |                       14.508 |                  14.140 |                        14.084 |                        14.356 |                              14.471 |
| Create / 3 components                 |       0 |                 16.596 |                       17.356 |                  16.742 |                        17.273 |                        19.235 |                              16.059 |
| System / 1 component                  |       0 |                  1.424 |                        1.407 |                   0.467 |                         0.351 |                         1.166 |                               1.133 |
| System / 1 component                  |      10 |                  5.328 |                        5.321 |                   0.333 |                         0.244 |                         4.038 |                               4.125 |
| System / 2 components                 |       0 |                  3.308 |                        2.862 |                   1.010 |                         0.724 |                         2.895 |                               2.464 |
| System / 2 components                 |      10 |                  8.063 |                        5.965 |                   1.628 |                         1.245 |                         4.873 |                               5.026 |
| System / 3 components                 |       0 |                  4.390 |                        4.494 |                   1.545 |                         1.123 |                         4.548 |                               4.415 |
| System / 3 components                 |      10 |                  9.089 |                        9.358 |                   2.260 |                         1.607 |                         6.308 |                               6.916 |
| System / 2 components, 4 compositions |       0 |                  3.086 |                        3.069 |                   1.426 |                         0.945 |                         2.802 |                               2.549 |

### Numeric callbacks

| Scenario                              | Padding | numericComponent + query.forEach | numericComponent + query.forEachStable | numericComponent + query.forEachComponents | numericComponent + query.forEachStableComponents | numericComponent + query.forEachEntityComponents | numericComponent + query.forEachStableEntityComponents |
| ------------------------------------- | ------: | -------------------------------: | -------------------------------------: | -----------------------------------------: | -----------------------------------------------: | -----------------------------------------------: | -----------------------------------------------------: |
| Create / 1 component                  |       0 |                           48.807 |                                 47.025 |                                     47.905 |                                           48.015 |                                           48.596 |                                                 46.134 |
| Create / 2 components                 |       0 |                          118.702 |                                119.716 |                                    117.225 |                                          121.366 |                                          118.542 |                                                115.680 |
| Create / 3 components                 |       0 |                          285.914 |                                287.300 |                                    288.143 |                                          284.055 |                                          280.929 |                                                290.761 |
| System / 1 component                  |       0 |                           40.160 |                                 38.830 |                                     35.742 |                                           34.366 |                                           38.813 |                                                 37.432 |
| System / 1 component                  |      10 |                           45.630 |                                 44.330 |                                     36.652 |                                           37.461 |                                           43.359 |                                                 45.676 |
| System / 2 components                 |       0 |                           86.103 |                                 86.442 |                                     65.571 |                                           60.882 |                                           85.332 |                                                 81.554 |
| System / 2 components                 |      10 |                          178.909 |                                175.516 |                                    127.326 |                                          125.995 |                                          165.885 |                                                159.109 |
| System / 3 components                 |       0 |                          134.870 |                                137.293 |                                    111.459 |                                          109.714 |                                          133.911 |                                                125.766 |
| System / 3 components                 |      10 |                          255.322 |                                256.944 |                                    203.732 |                                          195.788 |                                          240.152 |                                                234.393 |
| System / 2 components, 4 compositions |       0 |                           84.131 |                                 82.921 |                                     62.381 |                                           62.200 |                                           81.531 |                                                 78.543 |

### Iterators and columns

| Scenario                              | Padding | for…of query | for…of query.iterateComponents() | numericComponent + for…of query | numericComponent + for…of query.iterateComponents() | query.forEachColumns |
| ------------------------------------- | ------: | -----------: | -------------------------------: | ------------------------------: | --------------------------------------------------: | -------------------: |
| Create / 1 component                  |       0 |        8.751 |                            9.045 |                          45.678 |                                              47.108 |                9.938 |
| Create / 2 components                 |       0 |       14.438 |                           14.506 |                         117.397 |                                             121.454 |               13.473 |
| Create / 3 components                 |       0 |       16.888 |                           16.610 |                         291.157 |                                             288.948 |               22.565 |
| System / 1 component                  |       0 |        4.267 |                            7.704 |                          48.488 |                                              58.031 |                0.102 |
| System / 1 component                  |      10 |       13.195 |                           18.789 |                          56.514 |                                              65.077 |                0.111 |
| System / 2 components                 |       0 |        9.840 |                           13.272 |                         102.172 |                                             124.174 |                0.131 |
| System / 2 components                 |      10 |       14.208 |                           19.770 |                         211.624 |                                             216.143 |                0.195 |
| System / 3 components                 |       0 |        9.339 |                           15.331 |                         156.175 |                                             171.005 |                0.231 |
| System / 3 components                 |      10 |       14.363 |                           22.391 |                         280.511 |                                             284.577 |                0.340 |
| System / 2 components, 4 compositions |       0 |        7.825 |                           12.694 |                          94.104 |                                             127.182 |                0.132 |

## Chromium — all 17 modes

Separate browser runs use the same workload set and checksum validation. Chromium values are not extrapolated from Node.

### Object callbacks

| Scenario                              | Padding | query.forEach — Entity | query.forEachStable — Entity | query.forEachComponents | query.forEachStableComponents | query.forEachEntityComponents | query.forEachStableEntityComponents |
| ------------------------------------- | ------: | ---------------------: | ---------------------------: | ----------------------: | ----------------------------: | ----------------------------: | ----------------------------------: |
| Create / 1 component                  |       0 |                  7.000 |                        6.800 |                   6.800 |                         6.500 |                         7.000 |                               6.700 |
| Create / 2 components                 |       0 |                 10.500 |                       10.800 |                  11.500 |                         9.700 |                        10.000 |                              10.400 |
| Create / 3 components                 |       0 |                 13.000 |                       13.100 |                  13.300 |                        13.000 |                        12.900 |                              13.200 |
| System / 1 component                  |       0 |                  1.370 |                        1.365 |                   0.145 |                         0.130 |                         1.290 |                               1.155 |
| System / 1 component                  |      10 |                  4.925 |                        4.810 |                   0.245 |                         0.230 |                         3.700 |                               6.510 |
| System / 2 components                 |       0 |                  2.100 |                        2.090 |                   0.335 |                         0.240 |                         1.615 |                               2.750 |
| System / 2 components                 |      10 |                  6.870 |                        6.565 |                   1.010 |                         0.670 |                         4.780 |                               4.670 |
| System / 3 components                 |       0 |                  4.460 |                        4.425 |                   0.765 |                         0.710 |                         4.080 |                               4.200 |
| System / 3 components                 |      10 |                  8.415 |                        8.495 |                   1.035 |                         0.890 |                         6.605 |                               6.385 |
| System / 2 components, 4 compositions |       0 |                  2.950 |                        3.140 |                   0.700 |                         0.645 |                         2.290 |                               2.290 |

### Numeric callbacks

| Scenario                              | Padding | numericComponent + query.forEach | numericComponent + query.forEachStable | numericComponent + query.forEachComponents | numericComponent + query.forEachStableComponents | numericComponent + query.forEachEntityComponents | numericComponent + query.forEachStableEntityComponents |
| ------------------------------------- | ------: | -------------------------------: | -------------------------------------: | -----------------------------------------: | -----------------------------------------------: | -----------------------------------------------: | -----------------------------------------------------: |
| Create / 1 component                  |       0 |                           38.100 |                                 38.400 |                                     39.000 |                                           38.300 |                                           39.100 |                                                 39.800 |
| Create / 2 components                 |       0 |                           89.600 |                                 90.300 |                                     88.900 |                                           89.000 |                                           91.500 |                                                 92.700 |
| Create / 3 components                 |       0 |                          147.300 |                                148.600 |                                    144.100 |                                          139.100 |                                          247.100 |                                                148.100 |
| System / 1 component                  |       0 |                           32.965 |                                 32.915 |                                     29.390 |                                           29.605 |                                           41.645 |                                                 30.365 |
| System / 1 component                  |      10 |                           37.265 |                                 37.195 |                                     29.450 |                                           30.310 |                                           55.100 |                                                 33.170 |
| System / 2 components                 |       0 |                           64.325 |                                 61.985 |                                     51.090 |                                           50.945 |                                           81.930 |                                                 61.365 |
| System / 2 components                 |      10 |                          129.890 |                                129.035 |                                    100.445 |                                           98.835 |                                          151.050 |                                                154.970 |
| System / 3 components                 |       0 |                           91.170 |                                 89.095 |                                     76.170 |                                           81.455 |                                          113.690 |                                                112.755 |
| System / 3 components                 |      10 |                          186.930 |                                198.055 |                                    149.085 |                                          153.690 |                                          150.515 |                                                247.400 |
| System / 2 components, 4 compositions |       0 |                           64.490 |                                 64.785 |                                     50.125 |                                           51.170 |                                           43.880 |                                                 82.740 |

### Iterators and columns

| Scenario                              | Padding | for…of query | for…of query.iterateComponents() | numericComponent + for…of query | numericComponent + for…of query.iterateComponents() | query.forEachColumns |
| ------------------------------------- | ------: | -----------: | -------------------------------: | ------------------------------: | --------------------------------------------------: | -------------------: |
| Create / 1 component                  |       0 |       10.000 |                           10.500 |                          46.200 |                                              47.300 |                8.100 |
| Create / 2 components                 |       0 |       13.300 |                           14.200 |                         104.100 |                                             109.000 |               10.600 |
| Create / 3 components                 |       0 |       15.600 |                           18.200 |                         223.100 |                                             215.200 |               14.500 |
| System / 1 component                  |       0 |        4.170 |                            7.740 |                          44.035 |                                              53.215 |                0.105 |
| System / 1 component                  |      10 |       16.750 |                           22.865 |                          51.070 |                                              60.145 |                0.110 |
| System / 2 components                 |       0 |        8.285 |                           12.300 |                          95.230 |                                             116.795 |                0.150 |
| System / 2 components                 |      10 |       13.535 |                           19.265 |                         204.715 |                                             203.485 |                0.225 |
| System / 3 components                 |       0 |       10.385 |                           13.170 |                         129.045 |                                             131.120 |                0.235 |
| System / 3 components                 |      10 |       14.995 |                           20.740 |                         295.700 |                                             269.890 |                0.290 |
| System / 2 components, 4 compositions |       0 |        7.290 |                           11.830 |                          92.760 |                                              96.845 |                0.165 |

## Representative system case

Median for `SystemWithThreeComponents` with padding 0 and 100,000 active entities. `ns/entity` is normalized to active entities. This is one of seven system configurations and is useful for reading API overhead. Conclusions about other workloads should be drawn from the full tables.

| mode                             | API                                                    | Node median ms | Node ns/entity | Chromium median ms | Chromium ns/entity |
| -------------------------------- | ------------------------------------------------------ | -------------: | -------------: | -----------------: | -----------------: |
| stable                           | query.forEachStableComponents                          |          1.123 |         11.235 |              0.710 |              7.100 |
| stable-entity                    | query.forEachStable — Entity                           |          4.494 |         44.941 |              4.425 |             44.250 |
| stable-entity-components         | query.forEachStableEntityComponents                    |          4.415 |         44.153 |              4.200 |             42.000 |
| iterator-components              | for…of query.iterateComponents()                       |         15.331 |        153.315 |             13.170 |            131.700 |
| numeric-stable                   | numericComponent + query.forEachStableComponents       |        109.714 |       1097.144 |             81.455 |            814.550 |
| numeric-stable-entity-components | numericComponent + query.forEachStableEntityComponents |        125.766 |       1257.663 |            112.755 |           1127.550 |
| numeric-iterator-components      | numericComponent + for…of query.iterateComponents()    |        171.005 |       1710.047 |            131.120 |           1311.200 |
| columns                          | query.forEachColumns                                   |          0.231 |          2.314 |              0.235 |              2.350 |

## C# adapters and direct comparisons

C# results are a separate reference series from a custom Stopwatch harness, not BenchmarkDotNet. Date: 2026-12-29T09:05:59.4127335Z; .NET 8.0.13; libraries StaticECS 2.2.9, Arch 1.2.8.1-alpha, and DefaultEcs 0.17.2. The repository includes its own harness, described in the [C# README](https://github.com/VitProg/forge-ecs/blob/main/bench/doraku/csharp/README.md). Building it requires separately obtained and authorized StaticECS source at exactly version 2.2.9. The C# data retains generatedAtUtc and runtime/library metadata. ForgeECS libraryVersion is not attributed to C# data.

Raw timings for each C# adapter and current ForgeECS variants in Node and Chromium are preserved. The tables use the same entity count, padding, iterations, and checksum. They compare specific single-threaded implementations, layouts, and APIs. This is not a comparison of the best possible implementations in each language, a conclusion about Unity Burst/jobs, or a benchmark of the game itself.

### C# and ForgeECS in Node

| Scenario                              | Padding | C# StaticECS | C# Arch | C# DefaultEcs | Node query.forEachStableComponents | Node query.forEachStableEntityComponents | Node query.forEachColumns | Node for…of query.iterateComponents() | Node numericComponent + for…of query.iterateComponents() |
| ------------------------------------- | ------: | -----------: | ------: | ------------: | ---------------------------------: | ---------------------------------------: | ------------------------: | ------------------------------------: | -------------------------------------------------------: |
| Create / 1 component                  |       0 |        1.464 |   5.230 |        11.792 |                              9.239 |                                    9.047 |                     9.938 |                                 9.045 |                                                   47.108 |
| Create / 2 components                 |       0 |        1.665 |   5.474 |        26.481 |                             14.084 |                                   14.471 |                    13.473 |                                14.506 |                                                  121.454 |
| Create / 3 components                 |       0 |        2.826 |   5.827 |        15.335 |                             17.273 |                                   16.059 |                    22.565 |                                16.610 |                                                  288.948 |
| System / 1 component                  |       0 |        0.226 |   0.033 |         0.247 |                              0.351 |                                    1.133 |                     0.102 |                                 7.704 |                                                   58.031 |
| System / 1 component                  |      10 |        0.779 |   0.054 |         0.291 |                              0.244 |                                    4.125 |                     0.111 |                                18.789 |                                                   65.077 |
| System / 2 components                 |       0 |        0.291 |   0.068 |         0.410 |                              0.724 |                                    2.464 |                     0.131 |                                13.272 |                                                  124.174 |
| System / 2 components                 |      10 |        0.590 |   0.069 |         0.549 |                              1.245 |                                    5.026 |                     0.195 |                                19.770 |                                                  216.143 |
| System / 3 components                 |       0 |        0.363 |   0.091 |         0.626 |                              1.123 |                                    4.415 |                     0.231 |                                15.331 |                                                  171.005 |
| System / 3 components                 |      10 |        1.469 |   0.090 |         0.771 |                              1.607 |                                    6.916 |                     0.340 |                                22.391 |                                                  284.577 |
| System / 2 components, 4 compositions |       0 |        0.252 |   0.070 |         0.408 |                              0.945 |                                    2.549 |                     0.132 |                                12.694 |                                                  127.182 |

### C# and ForgeECS in Chromium

| Scenario                              | Padding | C# StaticECS | C# Arch | C# DefaultEcs | Chromium query.forEachStableComponents | Chromium query.forEachStableEntityComponents | Chromium query.forEachColumns | Chromium for…of query.iterateComponents() | Chromium numericComponent + for…of query.iterateComponents() |
| ------------------------------------- | ------: | -----------: | ------: | ------------: | -------------------------------------: | -------------------------------------------: | ----------------------------: | ----------------------------------------: | -----------------------------------------------------------: |
| Create / 1 component                  |       0 |        1.464 |   5.230 |        11.792 |                                  6.500 |                                        6.700 |                         8.100 |                                    10.500 |                                                       47.300 |
| Create / 2 components                 |       0 |        1.665 |   5.474 |        26.481 |                                  9.700 |                                       10.400 |                        10.600 |                                    14.200 |                                                      109.000 |
| Create / 3 components                 |       0 |        2.826 |   5.827 |        15.335 |                                 13.000 |                                       13.200 |                        14.500 |                                    18.200 |                                                      215.200 |
| System / 1 component                  |       0 |        0.226 |   0.033 |         0.247 |                                  0.130 |                                        1.155 |                         0.105 |                                     7.740 |                                                       53.215 |
| System / 1 component                  |      10 |        0.779 |   0.054 |         0.291 |                                  0.230 |                                        6.510 |                         0.110 |                                    22.865 |                                                       60.145 |
| System / 2 components                 |       0 |        0.291 |   0.068 |         0.410 |                                  0.240 |                                        2.750 |                         0.150 |                                    12.300 |                                                      116.795 |
| System / 2 components                 |      10 |        0.590 |   0.069 |         0.549 |                                  0.670 |                                        4.670 |                         0.225 |                                    19.265 |                                                      203.485 |
| System / 3 components                 |       0 |        0.363 |   0.091 |         0.626 |                                  0.710 |                                        4.200 |                         0.235 |                                    13.170 |                                                      131.120 |
| System / 3 components                 |      10 |        1.469 |   0.090 |         0.771 |                                  0.890 |                                        6.385 |                         0.290 |                                    20.740 |                                                      269.890 |
| System / 2 components, 4 compositions |       0 |        0.252 |   0.070 |         0.408 |                                  0.645 |                                        2.290 |                         0.165 |                                    11.830 |                                                       96.845 |

Arch is faster than ForgeECS `columns` in 7/7 Node system cases and 7/7 Chromium cases. Per-case C# and ForgeECS medians remain in the tables. Creation calls Entity.add for every mode except `columns`, which uses Entity.ensure. Adding a numeric component creates a checked view. Iterator modes do not iterate during creation cases. No language winner is inferred from these selected adapters.

## Separate structural-change workload

This table measures a separate churn workload with 10,000 entities, 100 membership changes, and a full query pass per frame. It is not part of the seven Doraku-like scenarios and is not a direct comparison with C#.

| Mode             | Median ms/frame |
| ---------------- | --------------: |
| Entity / for     |           0.334 |
| Components / for |           0.314 |
| Stable / for     |           0.368 |
| Columns          |           0.165 |

Recorded at 2026-12-29T09:55:52.363Z, with 10 warmup frames, 100 measured frames, and 5 samples. Membership churn and cache rebuilds can change a choice based on the steady-state table.

## Mixed workloads and memory

A separate broad suite covers five scenarios with 10,000 entities: query/movement, composition churn, Multi add/clear, event/state dispatch, and destroy/load. These are practical mixed workloads with their own checksums, not a replacement for the focused API matrices above. Each median below is the total time for 100 iterations after 20 warmup iterations, using three samples. Snapshot has its own configuration in raw JSON.

| Workload                  | Node ms | Chromium ms | Checksum |
| ------------------------- | ------: | ----------: | -------: |
| Query movement            |  14.603 |      15.500 |  2400000 |
| Composition churn         | 119.558 |     110.600 |  4800000 |
| Multi add/clear           | 295.923 |     294.900 |  3600000 |
| Events and state dispatch |  10.637 |       8.000 |   240120 |
| Destroy and load          |  18.705 |      12.100 |     5054 |

Node reports a retained heap difference of 1.45 MiB between observations before and after the workload with GC. Chromium reports 16.03 MiB from the non-standard `performance.memory` without managed GC. These are not allocation totals and should not be compared. A separate V8 sampling estimate is 747.0 MiB with a 32768-byte interval and 23656 samples. The profile includes setup, warmup, checks, and teardown, so it is not an exact count of allocated bytes. JavaScript does not provide an exact equivalent to the .NET managed allocated-bytes counter in these tests.

Raw files: [Node broad suite](https://github.com/VitProg/forge-ecs/blob/main/bench/results-node-win32.json), [Chromium broad suite](https://github.com/VitProg/forge-ecs/blob/main/bench/results-chromium-win32.json), [Node allocation sampling](https://github.com/VitProg/forge-ecs/blob/main/bench/results-allocations-node-win32.json). Retained heap, sampled allocation estimates, and C# managed allocations have different definitions and observation windows. They cannot be combined into one metric.

The legacy Doraku-like protocol was also rerun on the current machine. Its raw results and [comparison of C# adapters with TypeScript](https://github.com/VitProg/forge-ecs/blob/main/bench/doraku/results-comparison.json) were generated from Node, Chromium, and custom Stopwatch C# raw suites. This protocol uses the shared ForgeECS adapter, not all 17 API variants above.

## Cost interpretation and API selection

- **Object components** work well for mixed/domain data and regular feature logic. `query.forEachComponents` passes records, while `query.forEachEntityComponents` adds Entity access for GIDs, relations, and entity methods.
- **Stable variants** forbid structural mutation in the callback and keep the iteration composition fixed. They do not guarantee a benefit when structural changes are frequent.
- **numericComponent checked views** check lifetime and numeric domain while providing object access to column storage. These checks and accessor calls contribute to the cost of large iterations.
- **Columns** provide direct TypedArray arithmetic and require respecting borrowed lifetimes and write ranges. They are a good candidate for profiled hot numeric kernels.
- **for-of modes** are convenient for sequential iteration. `query.iterateComponents()` passes tuples, while the Entity iterator provides the full Entity API. Iterator overhead appears in separate rows. Compare it with the actual work performed by the loop body.
- **Tuple and combined callbacks** can combine Entity with components, but callback shape, guard checks, and materialization have a cost. See `entity-components` and stable/numeric counterparts alongside the individual APIs.
- **Creation** uses Entity.add in every mode except `columns`, which calls Entity.ensure. Adding a numeric component materializes a checked view. Iterator traversal does not run in creation cases.
- **GC and memory** are not reported as zero. JS allocatedBytes is unavailable and appears as null in raw JSON. Calling GC between samples does not mean there was no churn or retained memory within the workload.

The benchmark does not include physics, rendering, Unity integration, Burst, wasm, or the full game. Ten cases and five samples provide a practical view, but do not replace a statistical model or an application profile.

## CPU profiles

Profiles were collected separately from throughput suites and show sampled CPU attribution for two selected kernels only. Their wall time cannot be compared with the timings in the tables above.

| mode    | Entities | Iterations | Profiled wall ms | CPU samples | Kernel frame sample share |
| ------- | -------: | ---------: | ---------------: | ----------: | ------------------------- |
| entity  |  100,000 |        500 |         1062.035 |         687 | runQuery (8.24%)          |
| columns |   10,000 |     10,000 |          205.655 |         136 | runColumns (1.17%)        |

The `entity` profile uses 100,000 entities and 500 iterations. `columns` uses 10,000 entities and 10,000 iterations. They represent different profiling workloads. These are diagnostic profiles, not throughput benchmarks or mode comparisons.

## Methodology and result provenance

- Node v24.24.0, V8 13.6.233.17-node.66, AMD Ryzen 7 6800H with Radeon Graphics, 16 logical CPUs. The Chromium suite includes runtime metadata in each raw JSON file.
- 100,000 matching entities. Padding 10 means 1,100,000 total entities. Each mode has ten cases, five independent samples, ten warmup passes, and twenty measured iterations. Creation uses two warmup batches and separate fresh-world samples.
- Setup, validation, warmup, and cleanup are outside system-pass timing. Medians are normalized to one pass. Cross-mode comparisons validate the case set, entity totals, iterations, and checksum.
- Each Node and Chromium JSON must match the package.json version (0.4.0). C# is identified by its own library/runtime versions and generatedAtUtc.
- C# uses a custom Stopwatch harness, while ForgeECS uses Node/Chromium timers. Measurements run sequentially and are not a statistical significance test.
- All suites share a refreshRunId and commit metadata. A single source hash is retained for Node/Chromium core modes.

## Dates and raw suites

| mode                                                   | Node UTC                 | Chromium UTC             | Node results                                                                                                                      | Chromium results                                                                                                                          |
| ------------------------------------------------------ | ------------------------ | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| query.forEach — Entity                                 | 2026-12-29T09:06:14.695Z | 2026-12-29T09:31:46.478Z | [Node JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-node-entity.json)                           | [Chromium JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-chromium-entity.json)                           |
| query.forEachStable — Entity                           | 2026-12-29T09:06:52.320Z | 2026-12-29T09:32:16.511Z | [Node JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-node-stable-entity.json)                    | [Chromium JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-chromium-stable-entity.json)                    |
| query.forEachComponents                                | 2026-12-29T09:06:25.992Z | 2026-12-29T09:31:55.150Z | [Node JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-node-components.json)                       | [Chromium JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-chromium-components.json)                       |
| query.forEachStableComponents                          | 2026-12-29T09:06:37.227Z | 2026-12-29T09:32:03.599Z | [Node JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-node-stable.json)                           | [Chromium JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-chromium-stable.json)                           |
| numericComponent + query.forEach                       | 2026-12-29T09:09:37.794Z | 2026-12-29T09:34:16.175Z | [Node JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-node-numeric-entity.json)                   | [Chromium JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-chromium-numeric-entity.json)                   |
| numericComponent + query.forEachStable                 | 2026-12-29T09:12:22.164Z | 2026-12-29T09:36:18.829Z | [Node JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-node-numeric-stable-entity.json)            | [Chromium JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-chromium-numeric-stable-entity.json)            |
| numericComponent + query.forEachComponents             | 2026-12-29T09:14:42.173Z | 2026-12-29T09:38:01.044Z | [Node JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-node-numeric-components.json)               | [Chromium JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-chromium-numeric-components.json)               |
| numericComponent + query.forEachStableComponents       | 2026-12-29T09:16:59.768Z | 2026-12-29T09:39:43.533Z | [Node JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-node-numeric-stable.json)                   | [Chromium JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-chromium-numeric-stable.json)                   |
| query.forEachColumns                                   | 2026-12-29T09:17:40.026Z | 2026-12-29T09:40:11.810Z | [Node JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-node-columns.json)                          | [Chromium JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-chromium-columns.json)                          |
| query.forEachEntityComponents                          | 2026-12-29T09:17:54.130Z | 2026-12-29T09:40:23.327Z | [Node JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-node-entity-components.json)                | [Chromium JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-chromium-entity-components.json)                |
| query.forEachStableEntityComponents                    | 2026-12-29T09:18:08.022Z | 2026-12-29T09:40:36.069Z | [Node JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-node-stable-entity-components.json)         | [Chromium JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-chromium-stable-entity-components.json)         |
| numericComponent + query.forEachEntityComponents       | 2026-12-29T09:20:48.457Z | 2026-12-29T09:42:42.338Z | [Node JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-node-numeric-entity-components.json)        | [Chromium JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-chromium-numeric-entity-components.json)        |
| numericComponent + query.forEachStableEntityComponents | 2026-12-29T09:23:24.836Z | 2026-12-29T09:45:02.002Z | [Node JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-node-numeric-stable-entity-components.json) | [Chromium JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-chromium-numeric-stable-entity-components.json) |
| for…of query                                           | 2026-12-29T09:23:46.273Z | 2026-12-29T09:45:24.822Z | [Node JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-node-iterator.json)                         | [Chromium JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-chromium-iterator.json)                         |
| for…of query.iterateComponents()                       | 2026-12-29T09:24:13.647Z | 2026-12-29T09:45:51.372Z | [Node JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-node-iterator-components.json)              | [Chromium JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-chromium-iterator-components.json)              |
| numericComponent + for…of query                        | 2026-12-29T09:27:17.742Z | 2026-12-29T09:48:46.561Z | [Node JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-node-numeric-iterator.json)                 | [Chromium JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-chromium-numeric-iterator.json)                 |
| numericComponent + for…of query.iterateComponents()    | 2026-12-29T09:30:37.200Z | 2026-12-29T09:51:42.305Z | [Node JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-node-numeric-iterator-components.json)      | [Chromium JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-chromium-numeric-iterator-components.json)      |

C# raw: [results-csharp-current.json](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-csharp-current.json). Churn raw: [results-churn-node.json](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-churn-node.json).

## Reproduction

Regular package installation and checks do not require .NET or a Unity checkout. Updating the comparative C# reference series is an optional benchmark procedure. The harness is in the repository, but building it requires separately obtained and authorized StaticECS 2.2.9 source. Details and the command using `-p:StaticEcsSource=...` are in the [C# harness README](https://github.com/VitProg/forge-ecs/blob/main/bench/doraku/csharp/README.md). After building it, run `pnpm bench:refresh` on one machine without parallel workloads. Refresh generates the Node/Chromium API matrix, C# reference, broad workloads, memory sampling, and CPU profiles. This procedure is not part of regular ForgeECS checks. Then run:

```powershell
pnpm bench:refresh
```

The package uses TypeScript npm:typescript@7.1.2 and pnpm pnpm@12.31.0. Modes: `entity`, `stable-entity`, `components`, `stable`, `numeric-entity`, `numeric-stable-entity`, `numeric-components`, `numeric-stable`, `columns`, `entity-components`, `stable-entity-components`, `numeric-entity-components`, `numeric-stable-entity-components`, `iterator`, `iterator-components`, `numeric-iterator`, `numeric-iterator-components`. Node/Chromium raw suites are stored separately in `bench/optimization/results-<runtime>-<mode>.json`. Full documentation: [07 Numeric Components](07-numeric-components.md), [08 Queries](08-queries.md), [20 Storage and Performance](20-storage-and-performance.md), [23 API Reference](23-api-reference.md).

---

[← Export reference](23-api-reference.md) · [Contents](index.md) · [Storage and memory](20-storage-and-performance.md)
