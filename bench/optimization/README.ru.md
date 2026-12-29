# Запуск бенчмарков ForgeECS

Результаты, методика, сравнение с C# и рекомендации по выбору API поддерживаются в единственной [главе 24 полного руководства](../../docs/full-docs/24-benchmarks.ru.md). Этот файл описывает только запуск harness.

## Полное обновление

Сравнение с C# adapters опционально. Для обновления C# reference нужен отдельно полученный и разрешённый исходник StaticECS 2.2.9. См. команду сборки с `-p:StaticEcsSource=...` в [README C# adapters](../doraku/csharp/README.ru.md). Обычные Node/Chromium серии не требуют .NET или Unity checkout. Для browser-серий нужен установленный Google Chrome.

```powershell
pnpm build
node bench/optimization/smoke.mjs
dotnet build bench/doraku/csharp/DorakuComparison.csproj -c Release --no-restore -p:StaticEcsSource=C:/path/to/StaticEcs/Src
pnpm bench:refresh
```

Runner запускает C#, каждый из 17 режимов Node.js, каждый из 17 режимов Chromium, membership churn и дополнительные mixed-workload/память серии последовательно. Не запускайте в это время сборку, тесты, profiler или другие бенчмарки. Raw JSON сохраняются в bench; status находится в .profiles. Нужные флаги GC выставляются автоматически.

После полного завершения серий:

```powershell
pnpm docs:check
pnpm docs:report
pnpm docs:links
```

Старые baseline-файлы сохраняют собственную дату и версию и не входят в таблицы текущих результатов.

## Отдельный режим

```powershell
node --expose-gc bench/optimization/run.mjs --mode entity-components --output bench/optimization/results-node-entity-components.json
node --expose-gc bench/optimization/churn.mjs --output bench/optimization/results-churn-node.json
```

Полный список режимов экспортирует executionModes из scenarios.ts. Для ручного browser-запуска используйте node bench/serve.mjs и адрес /bench/optimization/index.html?mode=columns. Нужны отдельный профиль Chrome и флаг --js-flags=--expose-gc; virtual-time-budget использовать нельзя.

## CPU sampling

```powershell
node --expose-gc bench/optimization/profile.mjs --mode entity --iterations 500 --output .profiles/query-entity.cpuprofile
node --expose-gc bench/optimization/profile.mjs --mode columns --iterations 10000 --output .profiles/query-columns.cpuprofile
```

Profiler работает после setup/warm-up и до проверки/освобождения. Поддерживаются режимы entity, components, stable и columns, параметры --entities, --warmup, --iterations, --output. Рядом с .cpuprofile сохраняется .summary.json. Профилирование проводится отдельно после обычных timing-серий: его wall time не используется для сравнения скорости. JIT inlining влияет на attribution; sampling не измеряет точные allocation bytes.
