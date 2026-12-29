# ForgeECS 0.4.0 — тесты, API и производительность

Пакет [ForgeECS](https://github.com/VitProg/forge-ecs/blob/main/package.json) версии **0.4.0**. Functional suite: **141/141** событий тестов прошли, ошибок 0. Проверки примеров: **87/87**. Это единый актуальный раздел результатов. Исходные данные остаются в [raw benchmark JSON](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/).

## Краткий вывод

Для component records используйте `query.forEachComponents` или, если состав обхода должен оставаться фиксированным, `query.forEachStableComponents`. Entity callbacks нужны, когда обработчику требуется Entity API. `query.forEachEntityComponents` объединяет Entity и typed component аргументы, что удобно при одновременном доступе к GID/связям и полям. `query.iterateComponents()` подходит для прямого `for…of` по tuples; измеряйте его с реальной работой цикла. Для плотной numeric арифметики сравните callback API с `query.forEachColumns`. `numericComponent` facade проверяет lifetime/domain при каждом доступе, поэтому object API имеет измеримую цену.

В семи системных cases Node `columns` быстрее C# StaticECS в 7/7, медленнее в 0/7; в Chromium — 7/7 быстрее и 0/7 медленнее. Arch быстрее ForgeECS `columns` в 7/7 cases Node и 7/7 Chromium. DefaultEcs быстрее `columns` в 0/7 cases Node и 0/7 Chromium. Это результаты конкретных adapters и одинаковых сценариев, без вывода о победе одного языка.

## Матрица измеряемых API

Mode labels в таблицах совпадают с CLI/raw данными; публичные методы написаны в camelCase. Каждый mode имеет 10 cases: три creation, шесть padded/regular system cases и одна multiple-composition system case. Node и Chromium измерены отдельно.

| mode                               | Публичный API                                              | Контракт и назначение                               |
| ---------------------------------- | ---------------------------------------------------------- | --------------------------------------------------- |
| `entity`                           | `query.forEach`                                            | Entity callback, snapshot candidates и live recheck |
| `stable-entity`                    | `query.forEachStable`                                      | Entity callback с запретом структурных изменений    |
| `components`                       | `query.forEachComponents`                                  | Callback с typed component records                  |
| `stable`                           | `query.forEachStableComponents`                            | Typed records и structural guard                    |
| `numeric-entity`                   | `numericComponent` + `query.forEach`                       | Entity API и checked numeric views                  |
| `numeric-stable-entity`            | `numericComponent` + `query.forEachStable`                 | Entity API и views под guard                        |
| `numeric-components`               | `numericComponent` + `query.forEachComponents`             | Typed numeric records со snapshot-семантикой        |
| `numeric-stable`                   | `numericComponent` + `query.forEachStableComponents`       | Typed numeric records и structural guard            |
| `columns`                          | `query.forEachColumns`                                     | IDs и typed columns в borrowed callback             |
| `entity-components`                | `query.forEachEntityComponents`                            | Entity вместе с компонентными аргументами           |
| `stable-entity-components`         | `query.forEachStableEntityComponents`                      | Entity и компоненты под structural guard            |
| `numeric-entity-components`        | `numericComponent` + `query.forEachEntityComponents`       | Entity и checked numeric views                      |
| `numeric-stable-entity-components` | `numericComponent` + `query.forEachStableEntityComponents` | Entity/views под structural guard                   |
| `iterator`                         | `for (const entity of query)`                              | Entity iteration с snapshot semantics               |
| `iterator-components`              | `for (const tuple of query.iterateComponents())`           | Component tuple iterator                            |
| `numeric-iterator`                 | `numericComponent` + Entity iterator                       | Numeric component access через Entity               |
| `numeric-iterator-components`      | `numericComponent` + `query.iterateComponents()`           | Numeric component tuple iterator                    |

Каждый mode имеет десять cases: три creation, шесть padded/regular system cases и одна multiple-composition system case. Node и Chromium измерены отдельно. Таблицы результатов ниже сгруппированы по callback API и итераторам.

## Node — все 17 режимов

Median миллисекунд на один system pass либо создание 100 000 сущностей. Строки creation одинаково вызывают Entity.add для всех object/facade/iterator modes; `numericComponent` добавляет checked view. `columns` вызывает Entity.ensure. Iterator не обходится в creation case, поэтому creation не включает стоимость iterator/tuple.

### Object callbacks

| Сценарий                          | Padding | query.forEach — Entity | query.forEachStable — Entity | query.forEachComponents | query.forEachStableComponents | query.forEachEntityComponents | query.forEachStableEntityComponents |
| --------------------------------- | ------: | ---------------------: | ---------------------------: | ----------------------: | ----------------------------: | ----------------------------: | ----------------------------------: |
| Создание / 1 компонент            |       0 |                  9.470 |                        9.018 |                   8.868 |                         9.239 |                         9.016 |                               9.047 |
| Создание / 2 компонента           |       0 |                 14.641 |                       14.508 |                  14.140 |                        14.084 |                        14.356 |                              14.471 |
| Создание / 3 компонента           |       0 |                 16.596 |                       17.356 |                  16.742 |                        17.273 |                        19.235 |                              16.059 |
| Система / 1 компонент             |       0 |                  1.424 |                        1.407 |                   0.467 |                         0.351 |                         1.166 |                               1.133 |
| Система / 1 компонент             |      10 |                  5.328 |                        5.321 |                   0.333 |                         0.244 |                         4.038 |                               4.125 |
| Система / 2 компонента            |       0 |                  3.308 |                        2.862 |                   1.010 |                         0.724 |                         2.895 |                               2.464 |
| Система / 2 компонента            |      10 |                  8.063 |                        5.965 |                   1.628 |                         1.245 |                         4.873 |                               5.026 |
| Система / 3 компонента            |       0 |                  4.390 |                        4.494 |                   1.545 |                         1.123 |                         4.548 |                               4.415 |
| Система / 3 компонента            |      10 |                  9.089 |                        9.358 |                   2.260 |                         1.607 |                         6.308 |                               6.916 |
| Система / 2 компонента, 4 состава |       0 |                  3.086 |                        3.069 |                   1.426 |                         0.945 |                         2.802 |                               2.549 |

### Numeric callbacks

| Сценарий                          | Padding | numericComponent + query.forEach | numericComponent + query.forEachStable | numericComponent + query.forEachComponents | numericComponent + query.forEachStableComponents | numericComponent + query.forEachEntityComponents | numericComponent + query.forEachStableEntityComponents |
| --------------------------------- | ------: | -------------------------------: | -------------------------------------: | -----------------------------------------: | -----------------------------------------------: | -----------------------------------------------: | -----------------------------------------------------: |
| Создание / 1 компонент            |       0 |                           48.807 |                                 47.025 |                                     47.905 |                                           48.015 |                                           48.596 |                                                 46.134 |
| Создание / 2 компонента           |       0 |                          118.702 |                                119.716 |                                    117.225 |                                          121.366 |                                          118.542 |                                                115.680 |
| Создание / 3 компонента           |       0 |                          285.914 |                                287.300 |                                    288.143 |                                          284.055 |                                          280.929 |                                                290.761 |
| Система / 1 компонент             |       0 |                           40.160 |                                 38.830 |                                     35.742 |                                           34.366 |                                           38.813 |                                                 37.432 |
| Система / 1 компонент             |      10 |                           45.630 |                                 44.330 |                                     36.652 |                                           37.461 |                                           43.359 |                                                 45.676 |
| Система / 2 компонента            |       0 |                           86.103 |                                 86.442 |                                     65.571 |                                           60.882 |                                           85.332 |                                                 81.554 |
| Система / 2 компонента            |      10 |                          178.909 |                                175.516 |                                    127.326 |                                          125.995 |                                          165.885 |                                                159.109 |
| Система / 3 компонента            |       0 |                          134.870 |                                137.293 |                                    111.459 |                                          109.714 |                                          133.911 |                                                125.766 |
| Система / 3 компонента            |      10 |                          255.322 |                                256.944 |                                    203.732 |                                          195.788 |                                          240.152 |                                                234.393 |
| Система / 2 компонента, 4 состава |       0 |                           84.131 |                                 82.921 |                                     62.381 |                                           62.200 |                                           81.531 |                                                 78.543 |

### Iterator и columns

| Сценарий                          | Padding | for…of query | for…of query.iterateComponents() | numericComponent + for…of query | numericComponent + for…of query.iterateComponents() | query.forEachColumns |
| --------------------------------- | ------: | -----------: | -------------------------------: | ------------------------------: | --------------------------------------------------: | -------------------: |
| Создание / 1 компонент            |       0 |        8.751 |                            9.045 |                          45.678 |                                              47.108 |                9.938 |
| Создание / 2 компонента           |       0 |       14.438 |                           14.506 |                         117.397 |                                             121.454 |               13.473 |
| Создание / 3 компонента           |       0 |       16.888 |                           16.610 |                         291.157 |                                             288.948 |               22.565 |
| Система / 1 компонент             |       0 |        4.267 |                            7.704 |                          48.488 |                                              58.031 |                0.102 |
| Система / 1 компонент             |      10 |       13.195 |                           18.789 |                          56.514 |                                              65.077 |                0.111 |
| Система / 2 компонента            |       0 |        9.840 |                           13.272 |                         102.172 |                                             124.174 |                0.131 |
| Система / 2 компонента            |      10 |       14.208 |                           19.770 |                         211.624 |                                             216.143 |                0.195 |
| Система / 3 компонента            |       0 |        9.339 |                           15.331 |                         156.175 |                                             171.005 |                0.231 |
| Система / 3 компонента            |      10 |       14.363 |                           22.391 |                         280.511 |                                             284.577 |                0.340 |
| Система / 2 компонента, 4 состава |       0 |        7.825 |                           12.694 |                          94.104 |                                             127.182 |                0.132 |

## Chromium — все 17 режимов

Отдельные браузерные прогоны, тот же набор workloads и проверка checksum. Значения Chromium не экстраполируются из Node.

### Object callbacks

| Сценарий                          | Padding | query.forEach — Entity | query.forEachStable — Entity | query.forEachComponents | query.forEachStableComponents | query.forEachEntityComponents | query.forEachStableEntityComponents |
| --------------------------------- | ------: | ---------------------: | ---------------------------: | ----------------------: | ----------------------------: | ----------------------------: | ----------------------------------: |
| Создание / 1 компонент            |       0 |                  7.000 |                        6.800 |                   6.800 |                         6.500 |                         7.000 |                               6.700 |
| Создание / 2 компонента           |       0 |                 10.500 |                       10.800 |                  11.500 |                         9.700 |                        10.000 |                              10.400 |
| Создание / 3 компонента           |       0 |                 13.000 |                       13.100 |                  13.300 |                        13.000 |                        12.900 |                              13.200 |
| Система / 1 компонент             |       0 |                  1.370 |                        1.365 |                   0.145 |                         0.130 |                         1.290 |                               1.155 |
| Система / 1 компонент             |      10 |                  4.925 |                        4.810 |                   0.245 |                         0.230 |                         3.700 |                               6.510 |
| Система / 2 компонента            |       0 |                  2.100 |                        2.090 |                   0.335 |                         0.240 |                         1.615 |                               2.750 |
| Система / 2 компонента            |      10 |                  6.870 |                        6.565 |                   1.010 |                         0.670 |                         4.780 |                               4.670 |
| Система / 3 компонента            |       0 |                  4.460 |                        4.425 |                   0.765 |                         0.710 |                         4.080 |                               4.200 |
| Система / 3 компонента            |      10 |                  8.415 |                        8.495 |                   1.035 |                         0.890 |                         6.605 |                               6.385 |
| Система / 2 компонента, 4 состава |       0 |                  2.950 |                        3.140 |                   0.700 |                         0.645 |                         2.290 |                               2.290 |

### Numeric callbacks

| Сценарий                          | Padding | numericComponent + query.forEach | numericComponent + query.forEachStable | numericComponent + query.forEachComponents | numericComponent + query.forEachStableComponents | numericComponent + query.forEachEntityComponents | numericComponent + query.forEachStableEntityComponents |
| --------------------------------- | ------: | -------------------------------: | -------------------------------------: | -----------------------------------------: | -----------------------------------------------: | -----------------------------------------------: | -----------------------------------------------------: |
| Создание / 1 компонент            |       0 |                           38.100 |                                 38.400 |                                     39.000 |                                           38.300 |                                           39.100 |                                                 39.800 |
| Создание / 2 компонента           |       0 |                           89.600 |                                 90.300 |                                     88.900 |                                           89.000 |                                           91.500 |                                                 92.700 |
| Создание / 3 компонента           |       0 |                          147.300 |                                148.600 |                                    144.100 |                                          139.100 |                                          247.100 |                                                148.100 |
| Система / 1 компонент             |       0 |                           32.965 |                                 32.915 |                                     29.390 |                                           29.605 |                                           41.645 |                                                 30.365 |
| Система / 1 компонент             |      10 |                           37.265 |                                 37.195 |                                     29.450 |                                           30.310 |                                           55.100 |                                                 33.170 |
| Система / 2 компонента            |       0 |                           64.325 |                                 61.985 |                                     51.090 |                                           50.945 |                                           81.930 |                                                 61.365 |
| Система / 2 компонента            |      10 |                          129.890 |                                129.035 |                                    100.445 |                                           98.835 |                                          151.050 |                                                154.970 |
| Система / 3 компонента            |       0 |                           91.170 |                                 89.095 |                                     76.170 |                                           81.455 |                                          113.690 |                                                112.755 |
| Система / 3 компонента            |      10 |                          186.930 |                                198.055 |                                    149.085 |                                          153.690 |                                          150.515 |                                                247.400 |
| Система / 2 компонента, 4 состава |       0 |                           64.490 |                                 64.785 |                                     50.125 |                                           51.170 |                                           43.880 |                                                 82.740 |

### Iterator и columns

| Сценарий                          | Padding | for…of query | for…of query.iterateComponents() | numericComponent + for…of query | numericComponent + for…of query.iterateComponents() | query.forEachColumns |
| --------------------------------- | ------: | -----------: | -------------------------------: | ------------------------------: | --------------------------------------------------: | -------------------: |
| Создание / 1 компонент            |       0 |       10.000 |                           10.500 |                          46.200 |                                              47.300 |                8.100 |
| Создание / 2 компонента           |       0 |       13.300 |                           14.200 |                         104.100 |                                             109.000 |               10.600 |
| Создание / 3 компонента           |       0 |       15.600 |                           18.200 |                         223.100 |                                             215.200 |               14.500 |
| Система / 1 компонент             |       0 |        4.170 |                            7.740 |                          44.035 |                                              53.215 |                0.105 |
| Система / 1 компонент             |      10 |       16.750 |                           22.865 |                          51.070 |                                              60.145 |                0.110 |
| Система / 2 компонента            |       0 |        8.285 |                           12.300 |                          95.230 |                                             116.795 |                0.150 |
| Система / 2 компонента            |      10 |       13.535 |                           19.265 |                         204.715 |                                             203.485 |                0.225 |
| Система / 3 компонента            |       0 |       10.385 |                           13.170 |                         129.045 |                                             131.120 |                0.235 |
| Система / 3 компонента            |      10 |       14.995 |                           20.740 |                         295.700 |                                             269.890 |                0.290 |
| Система / 2 компонента, 4 состава |       0 |        7.290 |                           11.830 |                          92.760 |                                              96.845 |                0.165 |

## Представительный system case

Median для `SystemWithThreeComponents` с padding 0, 100 000 активных entities. `ns/entity` нормализован к активным entities. Это одна из семи system конфигураций, полезная для чтения API-overhead; выводы о других workloads делаются по полным таблицам.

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

## C# adapters и прямые сравнения

C# результаты — отдельная reference-серия custom Stopwatch harness, не BenchmarkDotNet. Дата 2026-12-29T09:05:59.4127335Z; .NET 8.0.13; библиотеки StaticECS 2.2.9, Arch 1.2.8.1-alpha, DefaultEcs 0.17.2. Собственный harness включён в репозиторий и описан в [README C#](https://github.com/VitProg/forge-ecs/blob/main/bench/doraku/csharp/README.md). Для его сборки нужен отдельно полученный и разрешённый исходник StaticECS ровно версии 2.2.9. Для C# хранится generatedAtUtc и runtime/library metadata; ForgeECS libraryVersion к C# данным не приписывается.

Сохранены raw timings каждого C# adapter и актуальные ForgeECS варианты в Node и Chromium. В таблицах одинаковые entity count, padding, итерации и checksum. Они сопоставляют конкретные однопоточные реализации, layout и API. Это не сравнение лучших возможных реализаций языков, не вывод про Unity Burst/jobs и не benchmark самой игры.

### C# и ForgeECS в Node

| Сценарий                          | Padding | C# StaticECS | C# Arch | C# DefaultEcs | Node query.forEachStableComponents | Node query.forEachStableEntityComponents | Node query.forEachColumns | Node for…of query.iterateComponents() | Node numericComponent + for…of query.iterateComponents() |
| --------------------------------- | ------: | -----------: | ------: | ------------: | ---------------------------------: | ---------------------------------------: | ------------------------: | ------------------------------------: | -------------------------------------------------------: |
| Создание / 1 компонент            |       0 |        1.464 |   5.230 |        11.792 |                              9.239 |                                    9.047 |                     9.938 |                                 9.045 |                                                   47.108 |
| Создание / 2 компонента           |       0 |        1.665 |   5.474 |        26.481 |                             14.084 |                                   14.471 |                    13.473 |                                14.506 |                                                  121.454 |
| Создание / 3 компонента           |       0 |        2.826 |   5.827 |        15.335 |                             17.273 |                                   16.059 |                    22.565 |                                16.610 |                                                  288.948 |
| Система / 1 компонент             |       0 |        0.226 |   0.033 |         0.247 |                              0.351 |                                    1.133 |                     0.102 |                                 7.704 |                                                   58.031 |
| Система / 1 компонент             |      10 |        0.779 |   0.054 |         0.291 |                              0.244 |                                    4.125 |                     0.111 |                                18.789 |                                                   65.077 |
| Система / 2 компонента            |       0 |        0.291 |   0.068 |         0.410 |                              0.724 |                                    2.464 |                     0.131 |                                13.272 |                                                  124.174 |
| Система / 2 компонента            |      10 |        0.590 |   0.069 |         0.549 |                              1.245 |                                    5.026 |                     0.195 |                                19.770 |                                                  216.143 |
| Система / 3 компонента            |       0 |        0.363 |   0.091 |         0.626 |                              1.123 |                                    4.415 |                     0.231 |                                15.331 |                                                  171.005 |
| Система / 3 компонента            |      10 |        1.469 |   0.090 |         0.771 |                              1.607 |                                    6.916 |                     0.340 |                                22.391 |                                                  284.577 |
| Система / 2 компонента, 4 состава |       0 |        0.252 |   0.070 |         0.408 |                              0.945 |                                    2.549 |                     0.132 |                                12.694 |                                                  127.182 |

### C# и ForgeECS в Chromium

| Сценарий                          | Padding | C# StaticECS | C# Arch | C# DefaultEcs | Chromium query.forEachStableComponents | Chromium query.forEachStableEntityComponents | Chromium query.forEachColumns | Chromium for…of query.iterateComponents() | Chromium numericComponent + for…of query.iterateComponents() |
| --------------------------------- | ------: | -----------: | ------: | ------------: | -------------------------------------: | -------------------------------------------: | ----------------------------: | ----------------------------------------: | -----------------------------------------------------------: |
| Создание / 1 компонент            |       0 |        1.464 |   5.230 |        11.792 |                                  6.500 |                                        6.700 |                         8.100 |                                    10.500 |                                                       47.300 |
| Создание / 2 компонента           |       0 |        1.665 |   5.474 |        26.481 |                                  9.700 |                                       10.400 |                        10.600 |                                    14.200 |                                                      109.000 |
| Создание / 3 компонента           |       0 |        2.826 |   5.827 |        15.335 |                                 13.000 |                                       13.200 |                        14.500 |                                    18.200 |                                                      215.200 |
| Система / 1 компонент             |       0 |        0.226 |   0.033 |         0.247 |                                  0.130 |                                        1.155 |                         0.105 |                                     7.740 |                                                       53.215 |
| Система / 1 компонент             |      10 |        0.779 |   0.054 |         0.291 |                                  0.230 |                                        6.510 |                         0.110 |                                    22.865 |                                                       60.145 |
| Система / 2 компонента            |       0 |        0.291 |   0.068 |         0.410 |                                  0.240 |                                        2.750 |                         0.150 |                                    12.300 |                                                      116.795 |
| Система / 2 компонента            |      10 |        0.590 |   0.069 |         0.549 |                                  0.670 |                                        4.670 |                         0.225 |                                    19.265 |                                                      203.485 |
| Система / 3 компонента            |       0 |        0.363 |   0.091 |         0.626 |                                  0.710 |                                        4.200 |                         0.235 |                                    13.170 |                                                      131.120 |
| Система / 3 компонента            |      10 |        1.469 |   0.090 |         0.771 |                                  0.890 |                                        6.385 |                         0.290 |                                    20.740 |                                                      269.890 |
| Система / 2 компонента, 4 состава |       0 |        0.252 |   0.070 |         0.408 |                                  0.645 |                                        2.290 |                         0.165 |                                    11.830 |                                                       96.845 |

Arch быстрее ForgeECS `columns` в 7/7 системных cases Node и 7/7 Chromium; per-case C# и ForgeECS medians остаются в таблицах. Creation вызывает Entity.add для всех режимов, кроме `columns` с Entity.ensure. Добавление numeric component создаёт checked view; iterator modes не запускают итерацию в creation cases. Не выводим победителя языка по выбранным adapters.

## Отдельный workload структурных изменений

Эта таблица измеряет отдельный churn workload с 10 000 entities, 100 изменениями membership и полным query pass за frame. Это не часть семи Doraku-подобных сценариев и не прямое сравнение с C#.

| Mode             | Median мс/frame |
| ---------------- | --------------: |
| Entity / for     |           0.334 |
| Components / for |           0.314 |
| Stable / for     |           0.368 |
| Columns          |           0.165 |

Результаты: 2026-12-29T09:55:52.363Z, 10 warmup frames, 100 measured frames, 5 samples. Membership churn и cache rebuild способны изменить выбор, основанный на steady-state таблице.

## Смешанные workloads и память

Отдельный broad suite покрывает пять сценариев с 10 000 entities: query/movement, composition churn, Multi add/clear, events/state dispatch и destroy/load. Это практические смешанные workloads с собственными checksum, не замена узким API-матрицам выше. Каждый median ниже — суммарное время 100 iterations после 20 warmup, с тремя samples; snapshot имеет собственную конфигурацию из raw JSON.

| Workload                  | Node ms | Chromium ms | Checksum |
| ------------------------- | ------: | ----------: | -------: |
| Query movement            |  14.603 |      15.500 |  2400000 |
| Composition churn         | 119.558 |     110.600 |  4800000 |
| Multi add/clear           | 295.923 |     294.900 |  3600000 |
| Events and state dispatch |  10.637 |       8.000 |   240120 |
| Destroy and load          |  18.705 |      12.100 |     5054 |

Node сообщает retained heap difference 1.45 MiB между наблюдениями до/после workload с GC, а Chromium — 16.03 MiB из нестандартного `performance.memory` без управляемого GC. Это не allocation totals и эти числа не следует сопоставлять друг с другом. Отдельный V8 sampling estimate равен 747.0 MiB при интервале 32768 bytes и 23656 samples; профиль включает setup, warmup, checks и teardown и не является точным числом выделенных bytes. JS не предоставляет точный эквивалент .NET managed allocated-bytes counter в этих тестах.

Свежие исходники: [Node broad suite](https://github.com/VitProg/forge-ecs/blob/main/bench/results-node-win32.json), [Chromium broad suite](https://github.com/VitProg/forge-ecs/blob/main/bench/results-chromium-win32.json), [Node allocation sampling](https://github.com/VitProg/forge-ecs/blob/main/bench/results-allocations-node-win32.json). У retained heap, sampled allocation estimate и C# managed allocation разные определения и окна наблюдения. Их нельзя сводить к одной метрике.

Legacy Doraku-подобный протокол также переснят на текущей машине. Его raw результаты и [сравнение C# adapters с TS](https://github.com/VitProg/forge-ecs/blob/main/bench/doraku/results-comparison.json) сгенерированы из Node, Chromium и custom Stopwatch C# raw suites. Этот протокол использует общий ForgeECS adapter, а не все 17 вариантов API выше.

## Интерпретация стоимости и выбор API

- **Object components** удобны для mixed/domain данных и обычной feature-логики. `query.forEachComponents` передаёт records, а `query.forEachEntityComponents` добавляет Entity для GID, relations и entity methods.
- **Stable variants** запрещают structural mutation в callback и удерживают состав прохода. Они не гарантируют выигрыш при высокой частоте structural changes.
- **numericComponent checked views** проверяют lifetime и numeric domain, обеспечивая объектный доступ к column storage. Эти проверки и accessor calls входят в стоимость массового прохода.
- **Columns** дают прямую TypedArray арифметику и требуют соблюдать borrowed lifetime и диапазоны записей. Это хороший кандидат для профилированных горячих numeric kernels.
- **for-of modes** удобны для последовательного обхода. `query.iterateComponents()` передаёт tuples, а Entity iterator даёт полный Entity API. Итераторная обвязка отражена в отдельных строках, сопоставляйте её с фактической работой тела цикла.
- **Tuple и combined callbacks** могут объединять Entity с компонентами, но shape callback, проверка guard и materialization имеют цену. Смотрите `entity-components` и stable/numeric counterparts рядом с одиночными API.
- **Создание** использует Entity.add во всех режимах, кроме `columns`, который вызывает Entity.ensure. Добавление numeric component материализует checked view; обход iterator в creation case не выполняется.
- **GC и память** не представлены как ноль. JS allocatedBytes недоступен и в raw JSON имеет null. Вызов GC между samples не означает отсутствие churn или retained memory внутри workload.

Benchmark не включает physics, rendering, Unity integration, Burst, wasm либо полную игру. Все 10 cases и 5 samples полезны для практической картины, но не заменяют статистическую модель и профиль приложения.

## CPU profiles

Profiles собраны отдельно от throughput suites и описывают только sampled CPU attribution для двух выбранных kernels. Их wall time нельзя сравнивать с timings таблиц выше.

| mode    | Entities | Iterations | Profiled wall ms | CPU samples | Kernel frame sample share |
| ------- | -------: | ---------: | ---------------: | ----------: | ------------------------- |
| entity  |  100,000 |        500 |         1062.035 |         687 | runQuery (8.24%)          |
| columns |   10,000 |     10,000 |          205.655 |         136 | runColumns (1.17%)        |

`entity` профиль использует 100 000 entities и 500 iterations; `columns` — 10 000 entities и 10 000 iterations. Они отвечают разным profiling workloads. Это диагностические профили, не benchmark throughput и не сравнение режимов.

## Функциональная проверка и примеры

Functional suite запускается без `test/doraku.test.mjs`, поскольку этот файл относится к протоколу benchmark. Отчёт включает число реальных test pass/fail events. Полный список test-case имён остаётся в [raw functional result](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-functional-tests.json), чтобы этот раздел сохранял компактный итог.

141 functional events прошли из 141, Node v24.24.0, время 2026-12-29T11:23:49.531Z. 87 из 87 documentation examples прошли strict TypeScript и runtime execution. Проверены API-контракты, snapshot/stable guards, query operators, numeric domain/lifetime, events, state, graph и batch/copy. [примеры руководства](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-documentation-examples.json).

## Методика и происхождение результатов

- Node v24.24.0, V8 13.6.233.17-node.66, AMD Ryzen 7 6800H with Radeon Graphics, 16 logical CPUs. Chromium suite содержит runtime metadata в каждом raw JSON.
- 100 000 matching entities. Padding 10 означает 1 100 000 total entities. В каждом mode десять cases, пять независимых samples, десять warmup passes и двадцать измеренных iterations. Creation использует два warmup batch и отдельные fresh-world samples.
- Setup, validation, warmup и cleanup вне system-pass timing. Median нормализована на один pass. Cross-mode comparisons проверяют case set, entity totals, iterations и checksum.
- Каждый Node и Chromium JSON обязан совпасть с версией package.json (0.4.0). C# идентифицируется собственными library/runtime versions и generatedAtUtc.
- C# использует custom Stopwatch harness, ForgeECS — Node/Chromium timers. Измерения последовательные, не статистический тест значимости.
- Все suites связаны одним refreshRunId и commit metadata; для Node/Chromium core modes также проверяется единый source hash. Supplemental harness проверяет те же публичные результаты, но имеет собственный source hash после двух пред-timing исправлений: churn verifier перешёл на numeric descriptors для columns, а локальная переменная state переименована против TDZ; timed loops не менялись. После замеров оба supplemental harness-файла отформатированы Prettier без изменения поведения; raw сохраняют hash измеренных исходников.

## Даты и raw suites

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

C# raw: [results-csharp-current.json](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-csharp-current.json). Churn raw: [results-churn-node.json](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-churn-node.json). Functional raw: [results-functional-tests.json](https://github.com/VitProg/forge-ecs/blob/main/bench/optimization/results-functional-tests.json).

## Воспроизведение

Обычная установка и проверки пакета не требуют .NET или Unity checkout. Обновление сравнительной C# reference-серии — опциональная benchmark-процедура. Harness находится в репозитории, но его сборке нужен отдельно полученный и разрешённый исходник StaticECS 2.2.9. Подробности и команда с `-p:StaticEcsSource=...` приведены в [README C# harness](https://github.com/VitProg/forge-ecs/blob/main/bench/doraku/csharp/README.md). После его сборки `pnpm bench:refresh` запускается на одной машине без параллельных workloads. Refresh генерирует Node/Chromium API matrix, C# reference, broad workloads, memory sampling и CPU profiles. Эта процедура не входит в обычные проверки ForgeECS. После неё:

```powershell
pnpm bench:refresh
pnpm typecheck
pnpm test
pnpm docs:check
pnpm docs:report
pnpm docs:links
pnpm lint
pnpm format:check
```

Пакет использует TypeScript npm:typescript@7.1.2 и pnpm pnpm@12.31.0. Все mode: `entity`, `stable-entity`, `components`, `stable`, `numeric-entity`, `numeric-stable-entity`, `numeric-components`, `numeric-stable`, `columns`, `entity-components`, `stable-entity-components`, `numeric-entity-components`, `numeric-stable-entity-components`, `iterator`, `iterator-components`, `numeric-iterator`, `numeric-iterator-components`. Node/Chromium raw suites хранятся отдельно в `bench/optimization/results-<runtime>-<mode>.json`. Полная документация: [07 Numeric Components](07-numeric-components.md), [08 Queries](08-queries.md), [20 Storage and Performance](20-storage-and-performance.md), [23 API Reference](23-api-reference.md).

---

[← Справочник экспортов](23-api-reference.md) · [Оглавление](index.md) · [Хранилища и память](20-storage-and-performance.md)
