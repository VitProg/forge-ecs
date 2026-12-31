# @forge-ecs/pixi-3d

Версия 0.2.1 связывает ForgeECS с PixiJS 3D и использует `@forge-ecs/core` 0.5, `@forge-ecs/pixi` 0.2 и `@pixi/3d` 0.2.1 при PixiJS 8.

Пакет связывает ForgeECS с 3D-сценой PixiJS через типизированные view-компоненты и синхронизацию жизненного цикла. Требуются `@forge-ecs/core` 0.5, `@pixi/3d` 0.2.1 и PixiJS 8.

## Прямые 3D roots

Основной API напрямую связывает компоненты приложения. Для 3D позиция содержит числовые `x`, `y`, `z`. Компонент поворота может содержать углы Эйлера XYZ в радианах или quaternion с `x`, `y`, `z`, `w`. Компонент scale использует XYZ и по умолчанию равен `(1, 1, 1)`.

```ts
createPixi3DFeature({ parent, position: Position3D, rotation: Rotation3D });
```

Для логической 2D позиции укажите `position: Position2D` и `plane: 'xz'`. Числовые `x`, `y` преобразуются в мировые X и Z. Необязательный компонент `height` с одноимённым числовым полем задаёт мировую Y. Rotation в этом режиме содержит `angle` в радианах и преобразуется в engine yaw для модели, направленной вдоль локальной +X. Компоненты могут быть обычными или numeric. `previousPosition`, `previousRotation`, `previousScale` и `previousHeight` подключают значения предыдущего кадра для интерполяции по alpha в `world.render(alpha)`. Callback-режим `readPose`, `getAlpha` и `mapPose` остаётся отдельной взаимоисключающей опцией.

`mapLogicalXYToWorldXZ` преобразует логическую плоскость XY в мировую XZ, а `height` — в мировую Y. Для модели, направленной вдоль локальной +X, `planarAngleToYaw(angle)` преобразует логический курс XY в мировой yaw Pixi. Если задаёте engine yaw напрямую, передавайте его без дополнительного преобразования.

`Pixi3DVisual.create(entity, scope)` возвращает неподключённый `Container3D` или `Mesh3D`. Через `scope.track` можно зарегистрировать частично созданные roots для rollback при ошибке factory. Каждый root принадлежит одной ECS-сущности. Удаление `Pixi3DView` отсоединяет и уничтожает instance, сохраняя общую geometry, material и texture. При `clone()` и `copyFrom()` core копирует логический visual descriptor, а clone hook `Pixi3DView` возвращает пустую runtime-ссылку. Следующий render создаёт отдельный root через factory. Batch slot leases не копируются и выделяются отдельно.

Статические roots синхронизируются при создании и после `markPixi3DDirty`. `setPixi3DVisible` меняет видимость и помечает root для синхронизации. Добавьте тег `Pixi3DDynamic`, чтобы обновлять позу каждый render. Yaw интерполируется по кратчайшей дуге, quaternion использует сферическую интерполяцию.

## Picking и selection

Picking direct roots включён по умолчанию. Root получает Pixi 3D `eventMode = 'static'` и отправляет `Pixi3DSelectionRequest` с точным `EntityGID`, включая world, epoch, id и generation. По умолчанию `selection.gesture` равен `pointerdown`, сохраняя немедленный выбор. Для tap укажите `selection: { gesture: { mode: 'tap', movementThresholdPx: 5 } }`. Общий tracker требует down и up одного pointer, подавляет cancel и отпускание вне root, а после превышения порога в CSS-пикселях окончательно подавляет выбор для жеста.

Передайте интерактивный 3D объект в `selection.backgroundTarget`, чтобы получать отдельное событие `Pixi3DSelectionClearRequest` по его собственному жесту. Адаптер не меняет `eventMode` или hit area объекта. Всплывшее событие от ребёнка не очищает выбор, так как 3D event target указывает на ребёнка. `Pixi3DSelectionRequest.target` всегда содержит точный `EntityGID`. Приложение разрешает GID, хранит состояние выбора и отдельно обрабатывает запрос очистки:

```ts
world.systems.addEventReceiver(Pixi3DSelectionRequest, (request, ecs) => {
    ecs.query(all(Selected))
        .forEach((selected) => {
            return selected.delete(Selected);
        });
    const entity = ecs.resolve(request.target);

    if (entity) {
        entity.setTag(Selected);
    }
});
world.systems.addEventReceiver(Pixi3DSelectionClearRequest, (_request, ecs) => {
    ecs.query(all(Selected))
        .forEach((selected) => {
            return selected.delete(Selected);
        });
});
```

Root listeners хранятся в компоненте view и снимаются при удалении view или сущности, `World.reset()` и `World.dispose()`. Listener фона снимается системой при освобождении world. Клонированный view пустой, а созданный для копии root получает собственные listeners и GID. `picking: false` отключает запросы root и фона.

Picking отдельных `BatchedMesh3D` slots не поддерживается. Установленный engine сообщает pointer target на уровне контейнера batch, но публичный API событий и batch не возвращает индекс instance. Без внешнего hit-testing адаптера сопоставить batch hit с ECS-сущностью нельзя.

## Batched slots

Создайте `Pixi3DBatchSlotPool` для каждого `BatchedMesh3D` и выдавайте leases через `setPixi3DBatchSlot(entity, lease)`. Feature синхронизирует direct roots и batch slots. Lease привязан к точной identity сущности вместе с generation. При удалении сущности скрывается и освобождается только её актуальный slot. Геометрия и материал batch остаются ресурсами внешнего владельца.

Batch synchronizer записывает матрицу с translation, полными углами Эйлера или quaternion и scale. Освобождайте pool и batch согласно принятой политике владения ресурсами.

## Пример и snapshot

Полный browser пример показывает движение, selection, visibility, удаление и интерполяцию. Запустите `corepack pnpm --filter @forge-ecs/pixi-3d example:browser`. Для Vite 8 при разработке нужен Node.js 24. Проверка production bundle выполняется командой `corepack pnpm --filter @forge-ecs/pixi-3d example:browser:build`.

Pixi roots, pointer listeners и factory-функции относятся к runtime-данным. Храните serializable prefab identifier в компоненте приложения со stable ID. Перед сохранением удалите `Pixi3DView` и `Pixi3DVisual`: cleanup view снимает listeners и удаляет roots, сохраняя общую geometry и material. Затем вызовите `world.save()`. После `world.load(snapshot)` найдите prefab identifiers, выберите factory из registry приложения и задайте новый `Pixi3DVisual` через `setPixi3DVisual`. Система feature создаст новые roots при следующем `world.render(0)`. Запускаемый `examples/minimal.ts` показывает этот явный rebind для direct roots. Runtime-объекты не сериализуются, универсального автоматического восстановления нет.

Batch slot leases тоже являются runtime-данными. После загрузки отдельно создайте новые leases через `Pixi3DBatchSlotPool` приложения и назначьте их сущностям. Пакет не восстанавливает batch slots автоматически. Clone hooks оставляют runtime view и slot компоненты пустыми, чтобы не было двойного владения объектом или lease.

## Диагностика рендеринга

Фичи предоставляют runtime-контексты мира через `PixiRenderContexts` / `Pixi3DRenderContexts`. Передайте `renderer` для экранного выбора и `view` для проекции камеры в 3D. Необязательный `focusBounds` передаёт явное кадрирование контроллеру камеры или viewport приложения. Контексты существуют только во время выполнения и деактивируются при освобождении мира. Необязательная [интеграция Pixi DevTools](https://www.npmjs.com/package/@forge-ecs/devtools-pixi) обнаруживает их без изменения рендеринга.

Аренда batch-слота предоставляет `setGeometry(geometry, owner?)` и `readSnapshot(owner?)`. Снимок копирует локальную матрицу и видимость. Геометрия известна только после установки через аренду. Устаревшая аренда и несовпадающий владелец не могут читать или менять слот.
