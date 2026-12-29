# ForgeECS 0.5.0 — API y rendimiento

[ForgeECS](https://github.com/VitProg/forge-ecs/blob/main/package.json), versión **0.5.0**. Functional suite: **141/141** eventos de prueba superados, 0 errores. Comprobaciones de ejemplos: **87/87**. Este es el resumen actual de resultados. Los datos originales están en [JSON raw de benchmark](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/).

## Resumen

Para registros de componente, usa `query.forEachComponents` o, si necesitas mantener fija la composición del recorrido, `query.forEachStableComponents`. Los callbacks Entity sirven cuando el handler necesita la API Entity. `query.forEachEntityComponents` combina Entity con argumentos de componentes tipados, algo útil cuando se necesitan a la vez GID/relaciones y campos. `query.iterateComponents()` permite recorrer directamente tuples con `for…of`; mídelo con trabajo real dentro del bucle. Para cálculos numéricos densos, compara la API de callbacks con `query.forEachColumns`. La fachada `numericComponent` comprueba el ciclo de vida y el dominio numérico en cada acceso, así que la API de objetos tiene un coste medible.

En los siete escenarios de sistemas, `columns` supera a C# StaticECS en 7/7 casos de Node y 7/7 de Chromium, sin casos más lentos. Arch supera a ForgeECS `columns` en 7/7 casos de Node y 7/7 de Chromium. DefaultEcs supera a `columns` en 0/7 casos de ambos runtimes. Son resultados de adapters concretos y escenarios iguales, sin concluir que un lenguaje sea superior.

## Matriz de API medidas

Las etiquetas de modo de las tablas coinciden con los datos CLI/raw. Cada modo tiene 10 casos: tres de creación, seis casos de sistema padded/regular y un caso de sistema con varias composiciones. Node y Chromium se midieron por separado.

| mode                               | API pública                                                | Contrato y propósito                                               |
| ---------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------ |
| `entity`                           | `query.forEach`                                            | Callback Entity, snapshot de candidatos y comprobación actualizada |
| `stable-entity`                    | `query.forEachStable`                                      | Callback Entity con cambios estructurales bloqueados               |
| `components`                       | `query.forEachComponents`                                  | Callback con registros de componentes tipados                      |
| `stable`                           | `query.forEachStableComponents`                            | Registros tipados con structural guard                             |
| `numeric-entity`                   | `numericComponent` + `query.forEach`                       | API Entity y vistas numéricas checked                              |
| `numeric-stable-entity`            | `numericComponent` + `query.forEachStable`                 | API Entity y vistas bajo guard                                     |
| `numeric-components`               | `numericComponent` + `query.forEachComponents`             | Registros numéricos tipados con semántica snapshot                 |
| `numeric-stable`                   | `numericComponent` + `query.forEachStableComponents`       | Registros numéricos tipados con structural guard                   |
| `columns`                          | `query.forEachColumns`                                     | IDs y columnas typed durante un callback borrowed                  |
| `entity-components`                | `query.forEachEntityComponents`                            | Entity y argumentos de componentes juntos                          |
| `stable-entity-components`         | `query.forEachStableEntityComponents`                      | Entity y componentes bajo structural guard                         |
| `numeric-entity-components`        | `numericComponent` + `query.forEachEntityComponents`       | Entity y vistas numéricas checked                                  |
| `numeric-stable-entity-components` | `numericComponent` + `query.forEachStableEntityComponents` | Entity/vistas bajo structural guard                                |
| `iterator`                         | `for (const entity of query)`                              | Iteración Entity con semántica snapshot                            |
| `iterator-components`              | `for (const tuple of query.iterateComponents())`           | Iterador de tuples de componentes                                  |
| `numeric-iterator`                 | `numericComponent` + iterador Entity                       | Acceso al componente numérico mediante Entity                      |
| `numeric-iterator-components`      | `numericComponent` + `query.iterateComponents()`           | Iterador de tuples de componentes numéricos                        |

Cada modo contiene diez casos: tres de creación, seis casos de sistema padded/regular y un caso de sistema con varias composiciones. Node y Chromium se midieron por separado. Las tablas siguientes agrupan los resultados por API de callback e iteradores.

## Node — los 17 modos

Mediana en milisegundos por pasada de sistema o por crear 100 000 entidades. Los casos de creación llaman a `Entity.add` en los modos object/fachada/iterador; `numericComponent` añade una vista checked. `columns` llama a `Entity.ensure`. En los casos de creación no se ejecuta la iteración, así que no se incluye el coste del iterador/tuple.

### Callbacks de objetos

| Caso                                     | Padding | query.forEach — Entity | query.forEachStable — Entity | query.forEachComponents | query.forEachStableComponents | query.forEachEntityComponents | query.forEachStableEntityComponents |
| ---------------------------------------- | ------: | ---------------------: | ---------------------------: | ----------------------: | ----------------------------: | ----------------------------: | ----------------------------------: |
| Creación / 1 componente                  |       0 |                  9.470 |                        9.018 |                   8.868 |                         9.239 |                         9.016 |                               9.047 |
| Creación / 2 componentes                 |       0 |                 14.641 |                       14.508 |                  14.140 |                        14.084 |                        14.356 |                              14.471 |
| Creación / 3 componentes                 |       0 |                 16.596 |                       17.356 |                  16.742 |                        17.273 |                        19.235 |                              16.059 |
| Sistema / 1 componente                   |       0 |                  1.424 |                        1.407 |                   0.467 |                         0.351 |                         1.166 |                               1.133 |
| Sistema / 1 componente                   |      10 |                  5.328 |                        5.321 |                   0.333 |                         0.244 |                         4.038 |                               4.125 |
| Sistema / 2 componentes                  |       0 |                  3.308 |                        2.862 |                   1.010 |                         0.724 |                         2.895 |                               2.464 |
| Sistema / 2 componentes                  |      10 |                  8.063 |                        5.965 |                   1.628 |                         1.245 |                         4.873 |                               5.026 |
| Sistema / 3 componentes                  |       0 |                  4.390 |                        4.494 |                   1.545 |                         1.123 |                         4.548 |                               4.415 |
| Sistema / 3 componentes                  |      10 |                  9.089 |                        9.358 |                   2.260 |                         1.607 |                         6.308 |                               6.916 |
| Sistema / 2 componentes, 4 composiciones |       0 |                  3.086 |                        3.069 |                   1.426 |                         0.945 |                         2.802 |                               2.549 |

### Callbacks numéricos

| Caso                                     | Padding | numericComponent + query.forEach | numericComponent + query.forEachStable | numericComponent + query.forEachComponents | numericComponent + query.forEachStableComponents | numericComponent + query.forEachEntityComponents | numericComponent + query.forEachStableEntityComponents |
| ---------------------------------------- | ------: | -------------------------------: | -------------------------------------: | -----------------------------------------: | -----------------------------------------------: | -----------------------------------------------: | -----------------------------------------------------: |
| Creación / 1 componente                  |       0 |                           48.807 |                                 47.025 |                                     47.905 |                                           48.015 |                                           48.596 |                                                 46.134 |
| Creación / 2 componentes                 |       0 |                          118.702 |                                119.716 |                                    117.225 |                                          121.366 |                                          118.542 |                                                115.680 |
| Creación / 3 componentes                 |       0 |                          285.914 |                                287.300 |                                    288.143 |                                          284.055 |                                          280.929 |                                                290.761 |
| Sistema / 1 componente                   |       0 |                           40.160 |                                 38.830 |                                     35.742 |                                           34.366 |                                           38.813 |                                                 37.432 |
| Sistema / 1 componente                   |      10 |                           45.630 |                                 44.330 |                                     36.652 |                                           37.461 |                                           43.359 |                                                 45.676 |
| Sistema / 2 componentes                  |       0 |                           86.103 |                                 86.442 |                                     65.571 |                                           60.882 |                                           85.332 |                                                 81.554 |
| Sistema / 2 componentes                  |      10 |                          178.909 |                                175.516 |                                    127.326 |                                          125.995 |                                          165.885 |                                                159.109 |
| Sistema / 3 componentes                  |       0 |                          134.870 |                                137.293 |                                    111.459 |                                          109.714 |                                          133.911 |                                                125.766 |
| Sistema / 3 componentes                  |      10 |                          255.322 |                                256.944 |                                    203.732 |                                          195.788 |                                          240.152 |                                                234.393 |
| Sistema / 2 componentes, 4 composiciones |       0 |                           84.131 |                                 82.921 |                                     62.381 |                                           62.200 |                                           81.531 |                                                 78.543 |

### Iteradores y columnas

| Caso                                     | Padding | for…of query | for…of query.iterateComponents() | numericComponent + for…of query | numericComponent + for…of query.iterateComponents() | query.forEachColumns |
| ---------------------------------------- | ------: | -----------: | -------------------------------: | ------------------------------: | --------------------------------------------------: | -------------------: |
| Creación / 1 componente                  |       0 |        8.751 |                            9.045 |                          45.678 |                                              47.108 |                9.938 |
| Creación / 2 componentes                 |       0 |       14.438 |                           14.506 |                         117.397 |                                             121.454 |               13.473 |
| Creación / 3 componentes                 |       0 |       16.888 |                           16.610 |                         291.157 |                                             288.948 |               22.565 |
| Sistema / 1 componente                   |       0 |        4.267 |                            7.704 |                          48.488 |                                              58.031 |                0.102 |
| Sistema / 1 componente                   |      10 |       13.195 |                           18.789 |                          56.514 |                                              65.077 |                0.111 |
| Sistema / 2 componentes                  |       0 |        9.840 |                           13.272 |                         102.172 |                                             124.174 |                0.131 |
| Sistema / 2 componentes                  |      10 |       14.208 |                           19.770 |                         211.624 |                                             216.143 |                0.195 |
| Sistema / 3 componentes                  |       0 |        9.339 |                           15.331 |                         156.175 |                                             171.005 |                0.231 |
| Sistema / 3 componentes                  |      10 |       14.363 |                           22.391 |                         280.511 |                                             284.577 |                0.340 |
| Sistema / 2 componentes, 4 composiciones |       0 |        7.825 |                           12.694 |                          94.104 |                                             127.182 |                0.132 |

## Chromium — los 17 modos

Son ejecuciones de navegador independientes con el mismo conjunto de workloads y comprobación de checksum. Los valores de Chromium no se extrapolan desde Node.

### Object callbacks

| Caso                                     | Padding | query.forEach — Entity | query.forEachStable — Entity | query.forEachComponents | query.forEachStableComponents | query.forEachEntityComponents | query.forEachStableEntityComponents |
| ---------------------------------------- | ------: | ---------------------: | ---------------------------: | ----------------------: | ----------------------------: | ----------------------------: | ----------------------------------: |
| Creación / 1 componente                  |       0 |                  7.000 |                        6.800 |                   6.800 |                         6.500 |                         7.000 |                               6.700 |
| Creación / 2 componentes                 |       0 |                 10.500 |                       10.800 |                  11.500 |                         9.700 |                        10.000 |                              10.400 |
| Creación / 3 componentes                 |       0 |                 13.000 |                       13.100 |                  13.300 |                        13.000 |                        12.900 |                              13.200 |
| Sistema / 1 componente                   |       0 |                  1.370 |                        1.365 |                   0.145 |                         0.130 |                         1.290 |                               1.155 |
| Sistema / 1 componente                   |      10 |                  4.925 |                        4.810 |                   0.245 |                         0.230 |                         3.700 |                               6.510 |
| Sistema / 2 componentes                  |       0 |                  2.100 |                        2.090 |                   0.335 |                         0.240 |                         1.615 |                               2.750 |
| Sistema / 2 componentes                  |      10 |                  6.870 |                        6.565 |                   1.010 |                         0.670 |                         4.780 |                               4.670 |
| Sistema / 3 componentes                  |       0 |                  4.460 |                        4.425 |                   0.765 |                         0.710 |                         4.080 |                               4.200 |
| Sistema / 3 componentes                  |      10 |                  8.415 |                        8.495 |                   1.035 |                         0.890 |                         6.605 |                               6.385 |
| Sistema / 2 componentes, 4 composiciones |       0 |                  2.950 |                        3.140 |                   0.700 |                         0.645 |                         2.290 |                               2.290 |

### Numeric callbacks

| Caso                                     | Padding | numericComponent + query.forEach | numericComponent + query.forEachStable | numericComponent + query.forEachComponents | numericComponent + query.forEachStableComponents | numericComponent + query.forEachEntityComponents | numericComponent + query.forEachStableEntityComponents |
| ---------------------------------------- | ------: | -------------------------------: | -------------------------------------: | -----------------------------------------: | -----------------------------------------------: | -----------------------------------------------: | -----------------------------------------------------: |
| Creación / 1 componente                  |       0 |                           38.100 |                                 38.400 |                                     39.000 |                                           38.300 |                                           39.100 |                                                 39.800 |
| Creación / 2 componentes                 |       0 |                           89.600 |                                 90.300 |                                     88.900 |                                           89.000 |                                           91.500 |                                                 92.700 |
| Creación / 3 componentes                 |       0 |                          147.300 |                                148.600 |                                    144.100 |                                          139.100 |                                          247.100 |                                                148.100 |
| Sistema / 1 componente                   |       0 |                           32.965 |                                 32.915 |                                     29.390 |                                           29.605 |                                           41.645 |                                                 30.365 |
| Sistema / 1 componente                   |      10 |                           37.265 |                                 37.195 |                                     29.450 |                                           30.310 |                                           55.100 |                                                 33.170 |
| Sistema / 2 componentes                  |       0 |                           64.325 |                                 61.985 |                                     51.090 |                                           50.945 |                                           81.930 |                                                 61.365 |
| Sistema / 2 componentes                  |      10 |                          129.890 |                                129.035 |                                    100.445 |                                           98.835 |                                          151.050 |                                                154.970 |
| Sistema / 3 componentes                  |       0 |                           91.170 |                                 89.095 |                                     76.170 |                                           81.455 |                                          113.690 |                                                112.755 |
| Sistema / 3 componentes                  |      10 |                          186.930 |                                198.055 |                                    149.085 |                                          153.690 |                                          150.515 |                                                247.400 |
| Sistema / 2 componentes, 4 composiciones |       0 |                           64.490 |                                 64.785 |                                     50.125 |                                           51.170 |                                           43.880 |                                                 82.740 |

### Iteradores y columnas

| Caso                                     | Padding | for…of query | for…of query.iterateComponents() | numericComponent + for…of query | numericComponent + for…of query.iterateComponents() | query.forEachColumns |
| ---------------------------------------- | ------: | -----------: | -------------------------------: | ------------------------------: | --------------------------------------------------: | -------------------: |
| Creación / 1 componente                  |       0 |       10.000 |                           10.500 |                          46.200 |                                              47.300 |                8.100 |
| Creación / 2 componentes                 |       0 |       13.300 |                           14.200 |                         104.100 |                                             109.000 |               10.600 |
| Creación / 3 componentes                 |       0 |       15.600 |                           18.200 |                         223.100 |                                             215.200 |               14.500 |
| Sistema / 1 componente                   |       0 |        4.170 |                            7.740 |                          44.035 |                                              53.215 |                0.105 |
| Sistema / 1 componente                   |      10 |       16.750 |                           22.865 |                          51.070 |                                              60.145 |                0.110 |
| Sistema / 2 componentes                  |       0 |        8.285 |                           12.300 |                          95.230 |                                             116.795 |                0.150 |
| Sistema / 2 componentes                  |      10 |       13.535 |                           19.265 |                         204.715 |                                             203.485 |                0.225 |
| Sistema / 3 componentes                  |       0 |       10.385 |                           13.170 |                         129.045 |                                             131.120 |                0.235 |
| Sistema / 3 componentes                  |      10 |       14.995 |                           20.740 |                         295.700 |                                             269.890 |                0.290 |
| Sistema / 2 componentes, 4 composiciones |       0 |        7.290 |                           11.830 |                          92.760 |                                              96.845 |                0.165 |

## Caso representativo de sistema

Mediana de `SystemWithThreeComponents` con padding 0 y 100 000 entities activas. `ns/entity` se normaliza al número de entidades activas. Es uno de siete casos de configuración de sistema y sirve para observar el overhead de API; los demás workloads se interpretan con las tablas completas.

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

## Adapters C# y comparaciones directas

Los resultados de C# son una serie de referencia independiente con un harness custom de Stopwatch, no BenchmarkDotNet. Fecha 2026-12-29T09:05:59.4127335Z; .NET 8.0.13; bibliotecas StaticECS 2.2.9, Arch 1.2.8.1-alpha y DefaultEcs 0.17.2. El harness propio está incluido y descrito en [README del harness C#](https://github.com/VitProg/forge-ecs/blob/main/bench/doraku/csharp/README.es.md). Para compilarlo se necesita obtener por separado, con autorización, el source de StaticECS exactamente en la versión 2.2.9. Para C# se conservan generatedAtUtc y los metadatos de runtime/biblioteca; no se atribuye una libraryVersion de ForgeECS a los datos C#.

Se conservaron los timings raw de cada adapter C# y las variantes actuales de ForgeECS en Node y Chromium. Las tablas usan el mismo número de entities, padding, iteraciones y checksum. Comparan implementaciones concretas de un solo hilo, layout y API. No comparan las mejores implementaciones posibles de cada lenguaje, no permiten conclusiones sobre Unity Burst/jobs y no son un benchmark del juego.

### C# y ForgeECS en Node

| Caso                                     | Padding | C# StaticECS | C# Arch | C# DefaultEcs | Node query.forEachStableComponents | Node query.forEachStableEntityComponents | Node query.forEachColumns | Node for…of query.iterateComponents() | Node numericComponent + for…of query.iterateComponents() |
| ---------------------------------------- | ------: | -----------: | ------: | ------------: | ---------------------------------: | ---------------------------------------: | ------------------------: | ------------------------------------: | -------------------------------------------------------: |
| Creación / 1 componente                  |       0 |        1.464 |   5.230 |        11.792 |                              9.239 |                                    9.047 |                     9.938 |                                 9.045 |                                                   47.108 |
| Creación / 2 componentes                 |       0 |        1.665 |   5.474 |        26.481 |                             14.084 |                                   14.471 |                    13.473 |                                14.506 |                                                  121.454 |
| Creación / 3 componentes                 |       0 |        2.826 |   5.827 |        15.335 |                             17.273 |                                   16.059 |                    22.565 |                                16.610 |                                                  288.948 |
| Sistema / 1 componente                   |       0 |        0.226 |   0.033 |         0.247 |                              0.351 |                                    1.133 |                     0.102 |                                 7.704 |                                                   58.031 |
| Sistema / 1 componente                   |      10 |        0.779 |   0.054 |         0.291 |                              0.244 |                                    4.125 |                     0.111 |                                18.789 |                                                   65.077 |
| Sistema / 2 componentes                  |       0 |        0.291 |   0.068 |         0.410 |                              0.724 |                                    2.464 |                     0.131 |                                13.272 |                                                  124.174 |
| Sistema / 2 componentes                  |      10 |        0.590 |   0.069 |         0.549 |                              1.245 |                                    5.026 |                     0.195 |                                19.770 |                                                  216.143 |
| Sistema / 3 componentes                  |       0 |        0.363 |   0.091 |         0.626 |                              1.123 |                                    4.415 |                     0.231 |                                15.331 |                                                  171.005 |
| Sistema / 3 componentes                  |      10 |        1.469 |   0.090 |         0.771 |                              1.607 |                                    6.916 |                     0.340 |                                22.391 |                                                  284.577 |
| Sistema / 2 componentes, 4 composiciones |       0 |        0.252 |   0.070 |         0.408 |                              0.945 |                                    2.549 |                     0.132 |                                12.694 |                                                  127.182 |

### C# y ForgeECS en Chromium

| Caso                                     | Padding | C# StaticECS | C# Arch | C# DefaultEcs | Chromium query.forEachStableComponents | Chromium query.forEachStableEntityComponents | Chromium query.forEachColumns | Chromium for…of query.iterateComponents() | Chromium numericComponent + for…of query.iterateComponents() |
| ---------------------------------------- | ------: | -----------: | ------: | ------------: | -------------------------------------: | -------------------------------------------: | ----------------------------: | ----------------------------------------: | -----------------------------------------------------------: |
| Creación / 1 componente                  |       0 |        1.464 |   5.230 |        11.792 |                                  6.500 |                                        6.700 |                         8.100 |                                    10.500 |                                                       47.300 |
| Creación / 2 componentes                 |       0 |        1.665 |   5.474 |        26.481 |                                  9.700 |                                       10.400 |                        10.600 |                                    14.200 |                                                      109.000 |
| Creación / 3 componentes                 |       0 |        2.826 |   5.827 |        15.335 |                                 13.000 |                                       13.200 |                        14.500 |                                    18.200 |                                                      215.200 |
| Sistema / 1 componente                   |       0 |        0.226 |   0.033 |         0.247 |                                  0.130 |                                        1.155 |                         0.105 |                                     7.740 |                                                       53.215 |
| Sistema / 1 componente                   |      10 |        0.779 |   0.054 |         0.291 |                                  0.230 |                                        6.510 |                         0.110 |                                    22.865 |                                                       60.145 |
| Sistema / 2 componentes                  |       0 |        0.291 |   0.068 |         0.410 |                                  0.240 |                                        2.750 |                         0.150 |                                    12.300 |                                                      116.795 |
| Sistema / 2 componentes                  |      10 |        0.590 |   0.069 |         0.549 |                                  0.670 |                                        4.670 |                         0.225 |                                    19.265 |                                                      203.485 |
| Sistema / 3 componentes                  |       0 |        0.363 |   0.091 |         0.626 |                                  0.710 |                                        4.200 |                         0.235 |                                    13.170 |                                                      131.120 |
| Sistema / 3 componentes                  |      10 |        1.469 |   0.090 |         0.771 |                                  0.890 |                                        6.385 |                         0.290 |                                    20.740 |                                                      269.890 |
| Sistema / 2 componentes, 4 composiciones |       0 |        0.252 |   0.070 |         0.408 |                                  0.645 |                                        2.290 |                         0.165 |                                    11.830 |                                                       96.845 |

Arch supera a ForgeECS `columns` en los 7/7 casos de sistema de Node y Chromium; las medianas de cada caso C#/ForgeECS aparecen en las tablas. Para creación se usa `Entity.add` en todos los modos salvo `columns`, que usa `Entity.ensure`. Al añadir un componente numérico se crea una vista checked; los modos iterador no iteran en los casos de creación. Estos adapters no permiten declarar vencedor a un lenguaje.

## Workload independiente de cambios estructurales

Esta tabla mide un workload churn independiente con 10 000 entities, 100 cambios de membership y una pasada completa de Query por frame. No forma parte de los siete escenarios parecidos a Doraku ni es una comparación directa con C#.

| Modo             | Mediana ms/frame |
| ---------------- | ---------------: |
| Entity / for     |            0.334 |
| Components / for |            0.314 |
| Stable / for     |            0.368 |
| Columns          |            0.165 |

Resultados: 2026-12-29T09:55:52.363Z, 10 frames de warmup, 100 frames medidos y 5 samples. El churn de membership y la reconstrucción de caché pueden cambiar la elección basada en la tabla steady-state.

## Workloads mixtos y memoria

Una broad suite independiente cubre cinco escenarios con 10 000 entities: query/movement, composition churn, Multi add/clear, events/state dispatch y destroy/load. Son workloads mixtos prácticos con checksum propio, no sustituyen a las matrices estrechas de API anteriores. Cada mediana siguiente es el tiempo total de 100 iteraciones tras 20 warmup, con tres samples; el snapshot tiene una configuración propia en el JSON raw.

| Workload                  | Node ms | Chromium ms | Checksum |
| ------------------------- | ------: | ----------: | -------: |
| Query movement            |  14.603 |      15.500 |  2400000 |
| Composition churn         | 119.558 |     110.600 |  4800000 |
| Multi add/clear           | 295.923 |     294.900 |  3600000 |
| Events and state dispatch |  10.637 |       8.000 |   240120 |
| Destroy and load          |  18.705 |      12.100 |     5054 |

Node informa una diferencia de heap retenido de 1.45 MiB entre las observaciones anterior y posterior al workload con GC. Chromium informa 16.03 MiB mediante `performance.memory`, no estándar y sin GC controlado. No son totales de asignación y no deben compararse entre sí. La estimación separada de sampling V8 es 747.0 MiB con intervalo de 32768 bytes y 23656 samples; el perfil incluye setup, warmup, comprobaciones y teardown y no representa un conteo exacto de bytes asignados. En estas pruebas, JS no ofrece un equivalente exacto al contador .NET de bytes asignados gestionados.

Datos fuente recientes: [suite broad de Node](https://github.com/VitProg/forge-ecs/blob/main/bench/results-node-win32.json), [suite broad de Chromium](https://github.com/VitProg/forge-ecs/blob/main/bench/results-chromium-win32.json) y [sampling de asignaciones Node](https://github.com/VitProg/forge-ecs/blob/main/bench/results-allocations-node-win32.json). Heap retenido, estimación de asignaciones por sampling y asignaciones gestionadas de C# tienen definiciones y ventanas de observación distintas. No se deben reducir a una misma métrica.

El protocolo parecido al legacy de Doraku también se volvió a medir en la máquina actual. Sus resultados raw y la [comparación de adapters C# con TS](https://github.com/VitProg/forge-ecs/blob/main/bench/doraku/results-comparison.json) se generaron a partir de las suites raw de Node, Chromium y el harness custom de Stopwatch C#. Este protocolo usa un adapter común de ForgeECS, no las 17 variantes de API anteriores.

## Interpretar costes y elegir una API

- **Object components** son útiles para datos mixtos/de dominio y lógica de features ordinaria. `query.forEachComponents` proporciona registros, y `query.forEachEntityComponents` añade Entity para GID, relaciones y métodos de la entidad.
- **Stable variants** prohíben mutaciones estructurales dentro del callback y mantienen fija la composición del recorrido. No garantizan una mejora cuando hay cambios estructurales frecuentes.
- **Las vistas checked de numericComponent** comprueban ciclo de vida y dominio numérico para ofrecer acceso como objeto al almacenamiento de columnas. Esas comprobaciones y los accesos del accessor forman parte del coste de un recorrido masivo.
- **Columns** ofrece aritmética directa con TypedArray y exige respetar el ciclo de vida borrowed y los rangos de los registros. Es una opción prometedora para kernels numéricos calientes identificados mediante profiling.
- **Los modos for-of** son cómodos para recorrer en secuencia. `query.iterateComponents()` entrega tuples y el iterador Entity ofrece la API completa de Entity. El coste del wrapper del iterador aparece en filas separadas; compáralo con el trabajo real del cuerpo del bucle.
- **Tuple y callbacks combinados** pueden agrupar Entity con componentes, pero tienen un coste por la forma del callback, la comprobación del guard y la materialización. Compara `entity-components` y sus variantes stable/numeric con las API individuales.
- **La creación** usa `Entity.add` en todos los modos, salvo `columns`, que llama a `Entity.ensure`. Añadir un componente numeric materializa una vista checked; en los casos de creación no se ejecuta la iteración.
- **GC y memoria** no se presentan como cero. JS no expone allocatedBytes, así que el JSON raw contiene `null`. Llamar a GC entre samples no significa que no haya churn ni heap retenido dentro del workload.

El benchmark no incluye física, renderizado, integración con Unity, Burst, wasm ni un juego completo. Los 10 casos y 5 samples son útiles para una referencia práctica, pero no sustituyen a un modelo estadístico ni al perfil de una aplicación.

## Perfiles de CPU

Los perfiles se recogieron por separado de las suites de throughput y solo describen la atribución de CPU por sampling de dos kernels elegidos. Su tiempo de pared no se debe comparar con los timings de las tablas anteriores.

| mode    | Entities | Iterations | Profiled wall ms | CPU samples | Kernel frame sample share |
| ------- | -------: | ---------: | ---------------: | ----------: | ------------------------- |
| entity  |  100,000 |        500 |         1062.035 |         687 | runQuery (8.24%)          |
| columns |   10,000 |     10,000 |          205.655 |         136 | runColumns (1.17%)        |

El perfil `entity` usa 100 000 entities y 500 iteraciones; `columns`, 10 000 entities y 10 000 iteraciones. Son workloads de perfilado distintos. Estos perfiles son diagnósticos, no miden el throughput del benchmark ni comparan modos.

## Metodología y origen de los resultados

- Node v24.24.0, V8 13.6.233.17-node.66, AMD Ryzen 7 6800H with Radeon Graphics, 16 CPUs lógicas. La suite Chromium incluye metadatos de runtime en cada JSON raw.
- 100 000 entities coincidentes. Padding 10 significa 1 100 000 entities totales. Cada modo tiene diez casos, cinco samples independientes, diez pasadas de warmup y veinte iteraciones medidas. La creación usa dos batches de warmup y worlds nuevos para los samples.
- Setup, validación, warmup y cleanup quedan fuera de la medición de una pasada de sistema. La mediana se normaliza a una pasada. Las comparaciones entre modos verifican el conjunto de casos, el total de entities, las iteraciones y el checksum.
- Cada JSON de Node y Chromium debe coincidir con la versión de `package.json` (0.5.0). C# se identifica con sus propias versiones de biblioteca/runtime y `generatedAtUtc`.
- C# usa el harness custom de Stopwatch; ForgeECS, timers de Node/Chromium. Las mediciones se hacen en secuencia y no constituyen una prueba de significación estadística.
- Todas las suites se vinculan mediante `refreshRunId` y metadatos de commit; los modos principales de Node/Chromium comparten un source hash.

## Fechas y suites raw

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

Raw de C#: [results-csharp-current.json](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-csharp-current.json). Churn raw: [results-churn-node.json](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-churn-node.json).

## Reproducción

La instalación y las comprobaciones normales del paquete no requieren .NET ni un checkout de Unity. Actualizar la serie de referencia C# es un procedimiento de benchmark opcional. El harness está en este repositorio, pero para compilarlo se necesita obtener por separado, con autorización, el source de StaticECS 2.2.9. La [README del harness C#](https://github.com/VitProg/forge-ecs/blob/main/bench/doraku/csharp/README.es.md) contiene los detalles y el comando `-p:StaticEcsSource=...`. Después de compilarlo, ejecuta `pnpm bench:refresh` en una máquina sin workloads paralelos. Refresh genera la matriz de API de Node/Chromium, la referencia C#, workloads amplios, sampling de memoria y perfiles de CPU. Este procedimiento no forma parte de las comprobaciones normales de ForgeECS. Después:

```powershell
pnpm bench:refresh
```

El paquete usa TypeScript npm:typescript@7.1.2

---

[← Referencia de exports](23-api-reference.md) · [Índice](index.md) · [Almacenamiento y memoria](20-storage-and-performance.md)
