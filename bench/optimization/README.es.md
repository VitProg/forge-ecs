# Ejecutar los benchmarks de ForgeECS

Los resultados, la metodología, la comparación con C# y las recomendaciones de API se mantienen en el [capítulo 24 de la guía completa](../../docs/es/24-benchmarks.md). Este archivo describe cómo ejecutar el harness.

## Actualización completa

La comparación con adapters C# es opcional. Para actualizar la referencia C# se necesita obtener por separado, con autorización, el source de StaticECS 2.2.9. Consulta el comando con `-p:StaticEcsSource=...` en el [README de adapters C#](../doraku/csharp/README.es.md). Las series normales de Node/Chromium no requieren .NET ni un checkout de Unity. Para las series de navegador, instala Google Chrome.

```powershell
pnpm build
node bench/optimization/smoke.mjs
dotnet build bench/doraku/csharp/DorakuComparison.csproj -c Release --no-restore -p:StaticEcsSource=C:/path/to/StaticEcs/Src
pnpm bench:refresh
```

El runner ejecuta C#, los 17 modos de Node.js, los 17 modos de Chromium, membership churn y series adicionales mixtas/de memoria, de forma secuencial. No ejecutes mientras tanto compilaciones, tests, profiler u otros benchmarks. Los JSON raw se guardan en bench y el estado, en `.profiles`. Los flags de GC necesarios se configuran automáticamente.

Después de completar todas las series:

```powershell
pnpm docs:check
pnpm docs:report
pnpm docs:links
```

Los archivos baseline antiguos conservan su propia fecha y versión y no se incluyen en las tablas de resultados actuales.

## Modo individual

```powershell
node --expose-gc bench/optimization/run.mjs --mode entity-components --output bench/optimization/results-node-entity-components.json
node --expose-gc bench/optimization/churn.mjs --output bench/optimization/results-churn-node.json
```

La lista completa de modos está exportada como `executionModes` desde `scenarios.ts`. Para ejecutar manualmente en un navegador, usa `node bench/serve.mjs` y la dirección `/bench/optimization/index.html?mode=columns`. Se necesita un perfil separado de Chrome y el flag `--js-flags=--expose-gc`; no se puede usar `virtual-time-budget`.

## Sampling de CPU

```powershell
node --expose-gc bench/optimization/profile.mjs --mode entity --iterations 500 --output .profiles/query-entity.cpuprofile
node --expose-gc bench/optimization/profile.mjs --mode columns --iterations 10000 --output .profiles/query-columns.cpuprofile
```

El profiler se ejecuta después de setup/warmup y antes de validar/liberar datos. Admite los modos entity, components, stable y columns, además de `--entities`, `--warmup`, `--iterations` y `--output`. Junto a cada `.cpuprofile` se guarda `.summary.json`. El perfilado se hace por separado, después de las series de timing normales: su tiempo de pared no se usa para comparar velocidad. JIT inlining influye en la atribución; el sampling no mide bytes exactos asignados.
