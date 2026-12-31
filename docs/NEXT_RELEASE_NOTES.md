# Next release notes queue

Maintainer planning note for changes merged after the currently recorded package releases. This file is not a published changelog and does not select a release version. Keep entries here until the relevant Core and adapter release versions and compatibility baseline are agreed. Do not copy these notes into historical release sections.

## ForgeECS DevTools automatic world discovery

### Confirmed merged changes

- Core PR [#2, “Expose on-demand world catalogs and opt-in system observations”](https://github.com/VitProg/forge-ecs/pull/2) merged as `b6a8940b35e4d080963a835d3037dffa90fac90d`.
    - Core exposes on-demand world catalogs for registered definitions and systems, with optional display names and descriptions.
    - Core provides opt-in observation of actual system executions. Observation wrappers are active only while subscribed, and original callbacks are restored after the last unsubscribe.
    - The PR explicitly made no Core version or release change.
- DevTools PR [#1, “Connect DevTools with only a world and discover metadata automatically”](https://github.com/VitProg/forge-ecs-devtools/pull/1) merged as `4a8286ab982ffc9c6825cef8ce069065e2f2c7f1`.
    - The adapter can attach with `attachDevtools(world)` and read registered catalogs, including later registrations and optional metadata.
    - Native event, state, and system observations are attached only during an active capture lease and are cleaned up when capture ends or the adapter is disposed.
    - The PR explicitly made no adapter version bump or publication. It states this source API is not included in npm adapter 0.1.2.

### Compatibility and release coordination

- Coordinate Core and DevTools adapter release versions and their supported compatibility range before describing this as a released integration.
- Current City, Cubes, and Nbody demo projects still depend on npm adapter 0.1.1 and use its options-based attachment API. Keep those demos unchanged until an agreed adapter release is available and a separate migration is reviewed.
- Do not infer a release version from the merge commits or current package manifests. Core PR #2 did not change the package version, and DevTools PR #1 did not publish an adapter release.

### Release checklist

- [ ] Agree on the Core and adapter versions that contain these changes and verify their compatibility.
- [ ] Confirm the release-facing behavior and API names against the selected published artifacts.
- [ ] When versions are selected, add concise English, Russian, and Spanish notes under the corresponding versioned headings in the Core changelog files (`CHANGELOG.md`, `CHANGELOG.ru.md`, and `CHANGELOG.es.md`).
- [ ] Coordinate equivalent localized notes in the DevTools package changelogs with that repository’s owner.
- [ ] Review demo migrations separately against the released adapter. Do not update demos to depend on unreleased source behavior.
- [ ] Remove or mark this planning entry complete only after the release notes are recorded in the appropriate versioned changelog sections.

## Краткая заметка по-русски

В Core PR [#2](https://github.com/VitProg/forge-ecs/pull/2), merge `b6a8940b35e4d080963a835d3037dffa90fac90d`, добавил каталог регистраций мира, необязательные имена и описания, а также opt-in наблюдение за фактическими вызовами систем. DevTools PR [#1](https://github.com/VitProg/forge-ecs-devtools/pull/1), merge `4a8286ab982ffc9c6825cef8ce069065e2f2c7f1`, подключает адаптер через `attachDevtools(world)` и использует каталог и наблюдатели на время активного сбора данных. Версии и публикации эти PR не меняли. Перед заметками в versioned changelog нужно согласовать версии Core и адаптера. Текущие демо City, Cubes и Nbody используют npm-адаптер 0.1.1 и старый API подключения, поэтому их следует мигрировать отдельным изменением после выхода согласованной версии.

## Nota breve en español

El PR de Core [#2](https://github.com/VitProg/forge-ecs/pull/2), merge `b6a8940b35e4d080963a835d3037dffa90fac90d`, añadió el catálogo de registros del mundo, nombres y descripciones opcionales, y observación opt-in de ejecuciones reales de sistemas. El PR de DevTools [#1](https://github.com/VitProg/forge-ecs-devtools/pull/1), merge `4a8286ab982ffc9c6825cef8ce069065e2f2c7f1`, permite conectar con `attachDevtools(world)` y usa el catálogo y los observadores durante una captura activa. Ningún PR cambió versiones ni publicó paquetes. Hay que acordar las versiones compatibles de Core y del adaptador antes de trasladar las notas a changelogs versionados. Los demos City, Cubes y Nbody actuales usan el adaptador npm 0.1.1 y su API anterior, por lo que su migración debe revisarse por separado después de una versión acordada.
