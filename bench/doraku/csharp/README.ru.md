# C# часть сравнения

Отдельный .NET 8 Release runner запускает реальные StaticECS 2.2.9, Arch 1.2.8.1-alpha и DefaultEcs 0.17.2. Это **custom Stopwatch harness, не BenchmarkDotNet**. Он реализует семь нормализованных сценариев Doraku, развёрнутых в десять наборов параметров, на той же Windows-машине, что Node/Chromium. Здесь нет подставленных результатов из чужого README.

## Сборка

Из корня standalone-репозитория укажите каталог `Src` из отдельно полученного и разрешённого к использованию StaticECS 2.2.9, commit `5f89bb6485c952ac702c89f4ac5a891971fb8cb6`:

```powershell
dotnet restore bench/doraku/csharp/DorakuComparison.csproj --locked-mode -p:StaticEcsSource=C:/path/to/StaticEcs/Src
dotnet build bench/doraku/csharp/DorakuComparison.csproj -c Release --no-restore -p:StaticEcsSource=C:/path/to/StaticEcs/Src
dotnet bench/doraku/csharp/bin/Release/net8.0/DorakuComparison.dll --output bench/doraku/results-csharp-win32.json
```

Используются .NET 8 runtime и SDK, способный собрать net8.0. На машине проверки установлены SDK 9.0.103 и runtime 8.0.13. NuGet-пакеты Arch/DefaultEcs закреплены на тех же версиях, что upstream SHA `e04b02726a8332015ee02efa8d1287cefe418c8a`. Коммитируемые `packages.lock.json` обоих проектов фиксируют прямые и транзитивные зависимости; `restore --locked-mode` проверяет их до сборки.

Runner и адаптеры находятся в этом репозитории. Исходники StaticECS 2.2.9 здесь не хранятся. `StaticEcsSource` — отдельная library project, которая компилирует внешний каталог `Src` с настройками Nullable=disable, Release/Optimize=true, без DEBUG/FFS_ECS_ENABLE_DEBUG. Зависимость FFS.StaticPack закреплена на 1.2.6. Unity не нужна, если внешний source path задан явно. Обычная установка, тесты и CI ForgeECS этот benchmark не запускают.

У проекта нет автоматического пути к Unity `Library/PackageCache`. Для запуска надо отдельно предоставить разрешённый source path именно указанного commit:

```powershell
dotnet restore bench/doraku/csharp/DorakuComparison.csproj --locked-mode -p:StaticEcsSource=C:/path/to/StaticEcs/Src
dotnet build bench/doraku/csharp/DorakuComparison.csproj -c Release --no-restore -p:StaticEcsSource=C:/path/to/StaticEcs/Src
```

Установка Unity для запуска с явно указанным исходником не требуется. Отсутствие нужного source path выдаёт ошибку до компиляции; runner не подменяет 2.2.9 другим NuGet-релизом.

## Параметры и единицы

По умолчанию: `--entities 100000 --warmup 10 --iterations 20 --samples 5 --creation-warmup 2`. Для smoke можно передать `--entities 100 --warmup 2 --iterations 3 --samples 2`. `--framework StaticECS|Arch|DefaultEcs` и `--scenario` с точным upstream именем ограничивают набор. Полные замеры разных runtimes запускать последовательно, без параллельной сборки и других benchmark.

- Системы: один независимый fixture на sample, десять warm-up и двадцать измеряемых проходов. Перед каждым fixture и после серии выполняется forced GC, вне таймера.
- Creation: два отдельных warm-up worlds и пять измеряемых fresh worlds; один measured pass создаёт N сущностей с 1/2/3 default-компонентами. Boot, type registration, cleanup и валидация вне таймера; tracking-массив entities заполняется только после замера. Arch Reserve включён в измеряемый creation, как upstream.
- `samples[].totalElapsedMs` — весь measured batch; `elapsedMs = totalElapsedMs / iterationsPerSample`. `meanMs`, `medianMs`, sample `stdDevMs` описывают один pass. `nsPerEntity` рассчитан из medianMs и N активных entities, не из total с padding.
- `allocatedBytes` — `GC.GetAllocatedBytesForCurrentThread()` delta на pass, `totalAllocatedBytes` — весь batch. Это managed allocated bytes .NET, не retained heap и не native память. JS память не должна напрямую сравниваться с этим числом без отдельной методики.

Все адаптеры проверяют actual entity count, каждое C1/C2/C3, untouched padding и одинаковый checksum вне таймера. Creation дополнительно проверяет уникальность entity handles. В MultipleComposition ровно один пустой **component**, не tag, назначается по i%4; валидация проверяет все четыре присутствия каждого объекта.

Arch использует scalar `InlineQuery<IForEach<...>>`, StaticECS — `Query<All<...>>().Entities()` foreach, DefaultEcs — scalar EntitySet iteration. SIMD, parallel workers и source-generated DefaultEcs systems в этом сравнении не участвуют. C2/C3=1 и actual padding=10 нормализованы во всех adapters, хотя upstream Arch игнорировал padding и оставлял C2/C3 нулевыми. Поэтому сравнение воспроизводит workload, а не побайтово копирует старые adapters и их ошибки.
