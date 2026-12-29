# Comparación con C#

Un runner independiente .NET 8 Release ejecuta StaticECS 2.2.9, Arch 1.2.8.1-alpha y DefaultEcs 0.17.2 reales. Es un **harness custom de Stopwatch, no BenchmarkDotNet**. Implementa siete escenarios Doraku normalizados, ampliados a diez conjuntos de parámetros, en la misma máquina Windows que Node/Chromium. No se han insertado resultados de un README ajeno.

## Compilación

Desde la raíz del repositorio standalone, indica el directorio `Src` de StaticECS 2.2.9 obtenido por separado y con autorización, commit `5f89bb6485c952ac702c89f4ac5a891971fb8cb6`:

```powershell
dotnet restore bench/doraku/csharp/DorakuComparison.csproj --locked-mode -p:StaticEcsSource=C:/path/to/StaticEcs/Src
dotnet build bench/doraku/csharp/DorakuComparison.csproj -c Release --no-restore -p:StaticEcsSource=C:/path/to/StaticEcs/Src
dotnet bench/doraku/csharp/bin/Release/net8.0/DorakuComparison.dll --output bench/doraku/results-csharp-win32.json
```

Se usa .NET 8 runtime y un SDK capaz de compilar net8.0. En la máquina de comprobación están instalados SDK 9.0.103 y runtime 8.0.13. Los paquetes NuGet Arch/DefaultEcs se fijan en las mismas versiones que el upstream SHA `e04b02726a8332015ee02efa8d1287cefe418c8a`. Los `packages.lock.json` versionados de ambos proyectos fijan dependencias directas y transitivas; `restore --locked-mode` las verifica antes de compilar.

El runner y sus adapters están en este repositorio. Aquí no se guardan las fuentes de StaticECS 2.2.9. `StaticEcsSource` es un proyecto library independiente que compila el directorio externo `Src` con Nullable=disable, Release/Optimize=true y sin DEBUG/FFS_ECS_ENABLE_DEBUG. La dependencia FFS.StaticPack está fijada en 1.2.6. No hace falta Unity si se especifica la ruta externa de fuente. La instalación normal, los tests y el CI de ForgeECS no ejecutan este benchmark.

El proyecto no tiene una ruta automática a Unity `Library/PackageCache`. Para ejecutarlo, proporciona una ruta source autorizada del commit indicado:

```powershell
dotnet restore bench/doraku/csharp/DorakuComparison.csproj --locked-mode -p:StaticEcsSource=C:/path/to/StaticEcs/Src
dotnet build bench/doraku/csharp/DorakuComparison.csproj -c Release --no-restore -p:StaticEcsSource=C:/path/to/StaticEcs/Src
```

No se necesita instalar Unity si se proporciona una fuente explícita. Si falta la ruta requerida, se produce un error antes de compilar; el runner no sustituye 2.2.9 por otra versión NuGet.

## Parámetros y unidades

Valores predeterminados: `--entities 100000 --warmup 10 --iterations 20 --samples 5 --creation-warmup 2`. Para smoke, se puede pasar `--entities 100 --warmup 2 --iterations 3 --samples 2`. `--framework StaticECS|Arch|DefaultEcs` y `--scenario` con el nombre upstream exacto limitan el conjunto. Ejecuta las mediciones completas de varios runtimes en secuencia, sin compilación paralela ni otros benchmarks.

- Sistemas: un fixture independiente por sample, diez pasadas de warmup y veinte medidas. Antes de cada fixture y después de la serie se fuerza GC fuera del timer.
- Creation: dos worlds independientes de warmup y cinco fresh worlds medidos; una pasada medida crea N entidades con 1/2/3 componentes predeterminados. Boot, registro de tipos, cleanup y validación quedan fuera del timer; el array de seguimiento de entidades se rellena después de medir. Arch Reserve está incluido en la creación medida, como en upstream.
- `samples[].totalElapsedMs` es todo el batch medido; `elapsedMs = totalElapsedMs / iterationsPerSample`. `meanMs`, `medianMs` y `stdDevMs` del sample describen una pasada. `nsPerEntity` se calcula con `medianMs` y N entities activas, no con el total que incluye padding.
- `allocatedBytes` es la diferencia de `GC.GetAllocatedBytesForCurrentThread()` por pasada; `totalAllocatedBytes`, del batch entero. Son bytes asignados managed de .NET, no heap retenido ni memoria nativa. No compares directamente la memoria de JS con ese número sin una metodología aparte.

Todos los adapters verifican fuera del timer el recuento real de entidades, cada C1/C2/C3, el padding intacto y el mismo checksum. La creación también comprueba que los handles de entidad sean únicos. En MultipleComposition se asigna exactamente un **component** vacío por i%4, no un tag; la validación comprueba las cuatro presencias de cada objeto.

Arch usa `InlineQuery<IForEach<...>>` escalar, StaticECS usa `Query<All<...>>().Entities()` con foreach y DefaultEcs, iteración escalar de EntitySet. Esta comparación no incluye SIMD, workers paralelos ni systems de DefaultEcs generados desde código. C2/C3=1 y padding real=10 se normalizan en todos los adapters, aunque el Arch upstream ignoraba el padding y dejaba C2/C3 en cero. Así se compara el workload y no se copian byte a byte los adapters antiguos con sus errores.
