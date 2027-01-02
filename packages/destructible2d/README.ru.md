# @forge-ecs/destructible2d

Backend-neutral слой состояния разрушения 2D-геометрии. Он группирует локальные cutter-полигоны по точной идентичности entity и исходной revision, выполняет один union/difference для dirty target, выдаёт immutable данные фрагментов и меняет зарегистрированные revisions только после подтверждения атомарного применения host-слоем.

Пакет не владеет ForgeECS World, телами Rapier, renderer, score, damage policy или игровым циклом. `DestructionGid` — transport identity DTO, структурно совместимый с Core `EntityGID`. Host связывает его со своей ECS identity и выполняет physics/render apply до вызова `acknowledgeApply`.

## Установка

```sh
npm install @forge-ecs/destructible2d@0.1.0 @forge-geometry2d/core@0.1.0
```

## Публичный API и lifecycle

```ts
const controller = new DestructionController(geometryBackend, {
    maxPendingApplyEvents: 32,
});
controller.registerTarget(sourceGid, polygon);
controller.queueCut({ sourceGid, baseRevision: 0, cutter });
const event = controller.processTick(1, 1).events[0];
if (event) controller.acknowledgeApply(event, exactNewFragmentGids);
```

`DestructionController` принимает injected `GeometryBackend`. `queueCut` проверяет exact identity, target, base revision, лимит очереди и отсутствие незавершённого commit. `processTick(tick, maxTargets)` синхронно ограничивает число dirty targets на вызов. Для каждого target он объединяет накопленные cutter-ы и делает одно difference. `maxPendingApplyEvents` (по умолчанию 256) ограничивает число подготовленных событий без host acknowledgement. При заполненной ёмкости оставшиеся targets сохраняются в очереди и отражаются в `deferredTargets`. Staged commit остаётся pending, пока host успешно не применит его и не вызовет `acknowledgeApply`.

Событие содержит connected polygon geometry, фактическую triangulation, convex pieces, revision и локальный центр масс. Physics mass/velocity и создание сущностей остаются обязанностью host. При неудачном host apply он может снять target с регистрации и снова зарегистрировать исходный pre-apply geometry, чтобы очистить staged попытку.

Carve сохраняет исходный GID и увеличивает revision. Split требует новые GID фрагментов в том же world и epoch. Destroy требует пустой список фрагментов. Возвращённые snapshots можно использовать для следующих cuts новых фрагментов.

`npm run example` запускает headless пример с очередью, staged commit и host acknowledgement. Идёт подготовка первого выпуска `0.1.0`; он ещё не опубликован.

Минимальный исполняемый пример находится в [`examples/headless.mjs`](examples/headless.mjs). Он создаёт target/cutter, обрабатывает split и подтверждает свежие fragment GID. В настоящем host вместо демонстрационных GID передавайте точные identities созданных ECS entities, только после успешной physics/render замены.
