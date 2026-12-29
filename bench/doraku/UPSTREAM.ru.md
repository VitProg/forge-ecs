# Контракт Ecs.CSharp.Benchmark и адаптация для TS

Проверено 2026-12-29 по [Doraku/Ecs.CSharp.Benchmark](https://github.com/Doraku/Ecs.CSharp.Benchmark) на commit [`e04b02726a8332015ee02efa8d1287cefe418c8a`](https://github.com/Doraku/Ecs.CSharp.Benchmark/tree/e04b02726a8332015ee02efa8d1287cefe418c8a). Лицензия исходников — [MIT No Attribution](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/LICENSE.md). В исходном наборе нет StaticECS: его C# и TS адаптеры добавляются отдельно.

Это карта upstream-сценариев для воспроизводимой адаптации, а не утверждение, что новый runner является BenchmarkDotNet или буквально повторяет все framework-specific реализации Doraku.

## Семь сценариев

Во всех семи классах указан `EntityCount = 100000`. Базовые C1/C2/C3 — отдельные структуры с одним `int Value`. Ниже arithmetic и padding описаны по DefaultEcs-реализации, где ненулевые входы заданы явно.

| Сценарий                                   | Создание и начальные данные                                                                             | Измеряемая операция                               | EntityPadding |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ------------- |
| CreateEntityWithOneComponent               | Новый пустой context перед measured iteration                                                           | 100 000 × create entity + добавить default C1     | Нет           |
| CreateEntityWithTwoComponents              | То же                                                                                                   | 100 000 × create entity + default C1, C2          | Нет           |
| CreateEntityWithThreeComponents            | То же                                                                                                   | 100 000 × create entity + default C1, C2, C3      | Нет           |
| SystemWithOneComponent                     | N active entities с C1=0; перед каждой — p пустых entities                                              | Один проход по C1: `C1.Value++`                   | 0 и 10        |
| SystemWithTwoComponents                    | N active с C1=0, C2=1; перед каждой — p entities, у которых по j%2 только C1 либо только C2 (default=0) | Query C1+C2: `C1.Value += C2.Value`               | 0 и 10        |
| SystemWithThreeComponents                  | N active с C1=0, C2=1, C3=1; padding по j%3 содержит только C1, только C2 либо только C3 (default=0)    | Query C1+C2+C3: `C1.Value += C2.Value + C3.Value` | 0 и 10        |
| SystemWithTwoComponentsMultipleComposition | N entities с C1=0, C2=1 и ровно одним дополнительным marker из Padding1..4 по i%4                       | Query C1+C2: `C1.Value += C2.Value`               | Нет           |

Суммарно получаются **10 конфигураций**: три create, шесть system с p=0/10 и один multiple-composition. При padding=10 система должна обновить те же 100 000 active entities из **1 100 000 total**, а не 100 000 total. В multiple-composition при N=100000 — четыре состава по 25 000 entities. Частичные padding-компоненты не должны изменяться от системного прохода.

Основные исходники:

- [Create1: definition](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/CreateEntityWithOneComponent/_CreateEntityWithOneComponent.cs), [реализация DefaultEcs](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/CreateEntityWithOneComponent/DefaultEcs.cs).
- [Create2: definition](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/CreateEntityWithTwoComponents/_CreateEntityWithTwoComponents.cs), [DefaultEcs](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/CreateEntityWithTwoComponents/DefaultEcs.cs).
- [Create3: definition](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/CreateEntityWithThreeComponents/_CreateEntityWithThreeComponents.cs), [DefaultEcs](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/CreateEntityWithThreeComponents/DefaultEcs.cs).
- [System1: definition](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/SystemWithOneComponent/_SystemWithOneComponent.cs), [DefaultEcs](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/SystemWithOneComponent/DefaultEcs.cs).
- [System2: definition](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/SystemWithTwoComponents/_SystemWithTwoComponents.cs), [DefaultEcs](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/SystemWithTwoComponents/DefaultEcs.cs).
- [System3: definition](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/SystemWithThreeComponents/_SystemWithThreeComponents.cs), [DefaultEcs](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/SystemWithThreeComponents/DefaultEcs.cs).
- [Multiple composition: definition](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/SystemWithTwoComponentsMultipleComposition/_SystemWithTwoComponentsMultipleComposition.cs), [DefaultEcs](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/SystemWithTwoComponentsMultipleComposition/DefaultEcs.cs).
- [DefaultEcs component fields](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/Contexts/DefaultEcsBaseContext.cs).

## Границы таймера и runner

Create-классы используют `[IterationSetup]` / `[IterationCleanup]`: новый context/world создаётся до iteration и освобождается после. Измеряется create-loop, не constructor/dispose мира. Однако в конкретных адаптерах дополнительные действия могут входить в measured method: например, Arch делает `world.Reserve(archetype, EntityCount)` прямо перед create-loop.

System-классы используют `[GlobalSetup]` / `[GlobalCleanup]`: world, entities, query и systems создаются заранее, один measured вызов выполняет один полный update. Значения C1 накапливаются между invocation, мир не пересоздаётся перед каждым update.

Общий [Program.cs](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/Program.cs) запускает BenchmarkDotNet со списком семи классов, сортирует вывод по скорости и отключает optimizations validator. Все классы имеют MemoryDiagnoser; hardware cache-miss counters добавляются условным `CHECK_CACHE_MISSES`. Исторический `Benchmark.bat` собирает Release с этим define и запускает категорию DefaultEcs; это не единственный допустимый CLI-filter runner.

В нашем same-machine runner допустимы другие warm-up/sample controls, но в отчёте нужно назвать их отдельно. Для create требуются свежие worlds на sample, для system — одинаковое число updates и checksum. Проверка результата выполняется вне timed region; арифметика остаётся в диапазоне int32, чтобы JS number и C# int давали одинаковые значения.

## Существенные различия внутри upstream

Исторический набор не везде выполняет абсолютно одинаковую подготовку данных. Поэтому для нового сравнения нужен **нормализованный Doraku-inspired контракт** из таблицы, а не попытка незаметно перенести каждую особенность в TS:

1. [ArchBaseContext](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/Contexts/ArchBaseContext.cs) создаёт entities с archetype без явного задания C2/C3=1. Их default Value остаётся 0. В [SystemWithTwoComponents/Arch.cs](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/SystemWithTwoComponents/Arch.cs) context принимает второй параметр как `int _` и игнорирует padding. В README прямо отмечено исключение padding для archetype-библиотек. Новый общий контракт должен задавать C2/C3=1 и одинаковый padding во всех измеряемых адаптерах.
2. [Frent System2](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/SystemWithTwoComponents/Frent.cs) создаёт пустой padding, тогда как DefaultEcs чередует частично совпадающие компоненты. Отчёт не должен называть эти historical варианты одинаковой композицией.
3. [Frent multiple-composition](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/SystemWithTwoComponentsMultipleComposition/Frent.cs) выбирает marker по `entityCount % 4`, а не `i % 4`. При N=100000 все entities получают Padding1; заявленных четырёх составов здесь фактически нет. В нашей адаптации нужны четыре группы с проверкой counts вне таймера.
4. Для сравнения с однопоточным JS выбираем scalar/single-thread C# API. Явные SIMD (`Vector256`, chunk SIMD), parallel jobs и source-generated specialized variants должны идти отдельными категориями. Лидер общей таблицы SIMD/multithread не является равноценным scalar baseline.
5. Контракт TS query включает snapshot кандидатов и liveness/filter recheck. C# adapters могут перечислять storage напрямую; эту цену TS нельзя прятать под вручную извлечённый массив компонентов, если целью является замер настоящего публичного API.

## Версии и исторические результаты

[Upstream csproj](https://github.com/Doraku/Ecs.CSharp.Benchmark/blob/e04b02726a8332015ee02efa8d1287cefe418c8a/source/Ecs.CSharp.Benchmark/Ecs.CSharp.Benchmark.csproj) таргетирует net8.0 и фиксирует BenchmarkDotNet.Diagnostics.Windows 0.13.12. Для участвующих в локальном сравнивании C# библиотек upstream задаёт **Arch 1.2.8.1-alpha** и **DefaultEcs 0.17.2**. Дополнительно там зафиксированы Frent 0.4.0-beta, Friflo.Engine.ECS 3.6.0, fennecs 0.1.1-beta, HypEcs 1.2.1, Myriad.ECS 49.0.0, TinyEcs.Main 1.2.0, Leopotam.Ecs/EcsLite 1.0.1, RelEcs 1.5.1, Scellecs.Morpeh 2023.1.0, Svelto.ECS 3.3.2, Flecs.NET.Release 3.2.11 и MonoGame.Extended.Entities 3.8.0. Это версии зафиксированного benchmark, не рекомендация устанавливать самые новые релизы.

В [сохранённых отчётах](https://github.com/Doraku/Ecs.CSharp.Benchmark/tree/e04b02726a8332015ee02efa8d1287cefe418c8a/results) указаны BenchmarkDotNet 0.13.12, Windows 11 build 26100.3194, **Intel Core i5-10505 3.20 GHz**, 6 physical / 12 logical cores, SDK 9.0.102, runtime **.NET 8.0.12**, X64 RyuJIT AVX2. Это другой компьютер и другая версия runtime относительно текущей Windows-машины проекта.

Нельзя делить новые TS timings на эти historical C# цифры и выдавать результат за установленный коэффициент быстродействия. Для этого нужны заново запущенные C# adapters на том же компьютере, с нормализованными данными и одинаковыми границами измерения. Upstream numbers можно показывать только отдельной справочной таблицей с явно указанным чужим железом и методом.

MemoryDiagnoser `Allocated` измеряет managed allocations .NET и не равен retained heap, RSS или total native memory. TS retained heap delta, V8 sampling estimates и .NET allocated bytes необходимо подписывать отдельно; столбец памяти разных runtime нельзя объединять под общим «Allocated» без сопоставимой методики. Microbenchmarks не моделируют весь игровой кадр с физикой/рендером.
