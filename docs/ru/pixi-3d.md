# Pixi 3D представления

[История изменений](changelog/pixi-3d.md)

`@forge-ecs/pixi-3d` связывает сущности ForgeECS с 3D-объектами PixiJS. Игровые данные хранятся в компонентах ECS. Feature создаёт Pixi root из фабрики `Pixi3DVisual` каждой визуальной сущности и синхронизирует root с её данными.

## Установка

Peer requirements пакета — ForgeECS Core `^0.5.0`, PixiJS `^8.24.0` и `@pixi/3d` `^0.2.1`. Пакет использует `@forge-ecs/pixi` `^0.2.1` как dependency.

```sh
pnpm add @forge-ecs/core@^0.5.0 @forge-ecs/pixi-3d@^0.2.1 pixi.js@^8.24.0 @pixi/3d@^0.2.1
```

## Первая сцена

Родительский `Container3D` задаёт место в дереве сцены Pixi, куда feature добавляет корни сущностей. В примере позиция игры состоит из двух чисел и отображается на плоскость земли. Для наглядности фабрика создаёт куб.

```ts
import { component, createWorld } from '@forge-ecs/core';
import { CubeGeometry, FlatMaterial, Mesh3D, View3D } from '@pixi/3d';
import { createPixi3DFeature, Pixi3DVisual, setPixi3DVisual } from '@forge-ecs/pixi-3d';
import { Application } from 'pixi.js';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const world = createWorld();
const application = new Application();

await application.init();
document.body.appendChild(application.canvas);
const view = new View3D({ autoResize: true });

view.camera.position.set(8, 9, 12);
view.camera.lookAt({ x: 0, y: 0, z: 0 });
application.stage.addChild(view);
const geometry = new CubeGeometry();
const material = new FlatMaterial({ baseColor: '#49d5a4' });

world.features.add(
    createPixi3DFeature({
        parent: view.root,
        position: Position,
        plane: 'xz',
    }),
);
world.initialize();

const actor = world.newEntity()
    .set(Position, { x: 2, y: 3 });

setPixi3DVisual(actor, () => {
    return new Mesh3D({ geometry, material });
});
world.render(1);
actor.destroy();
world.dispose();
```

Feature регистрирует привязанные к ней дескрипторы компонентов. Добавьте features до `world.initialize()`. Visual можно установить до или после инициализации. На следующем render-pass система создаст root и применит позу. Canvas и цикл рендеринга остаются ответственностью host application PixiJS.

## Позиция и движение

Для позиции в мировом 3D-пространстве используйте компонент с числовыми `x`, `y` и `z`. Необязательный rotation содержит углы Эйлера XYZ в радианах или quaternion. Необязательный scale содержит числовые XYZ и по умолчанию равен `(1, 1, 1)`.

Для логических координат игры в 2D передайте компонент с числовыми `x` и `y` и настройте `plane: 'xz'`. Мост отображает координаты на мировые X и Z. Необязательный компонент `height` с одноимённым числовым полем задаёт мировую Y. В этом режиме rotation содержит `angle` в радианах. Экспортируемые `mapLogicalXYToWorldXZ` и `planarAngleToYaw` выполняют преобразования координат.

Подходят обычные и numeric-компоненты ForgeECS. Для интерполяции между тиками привяжите предыдущие значения через `previousPosition`, `previousRotation`, `previousScale` или `previousHeight`. В типизированном режиме `world.render(alpha)` передаёт alpha интерполяции. Tag `Pixi3DDynamic` включает синхронизацию каждый render. Статические roots синхронизируются при создании и после `markPixi3DDirty(entity)`.

Если структура данных приложения отличается от этих форм, используйте пользовательские callbacks `readPose`, `getAlpha` и `mapPose` вместе. `readPreviousPose` необязателен. `Pixi3DPose` — форма логической позы, `Pixi3DWorldPosition` — преобразованной мировой позиции.

## Видимость

Root видим, если у сущности нет `Pixi3DVisible`. Вызов `setPixi3DVisible(entity, false)` записывает значение и помечает статический root для синхронизации. Передайте `true`, чтобы снова его показать. Для динамического root видимость применяется при следующем render.

## Контекст рендеринга во время работы

После инициализации `createPixi3DFeature` добавляет `Pixi3DRenderContext` в ресурс мира `Pixi3DRenderContexts`. Runtime-контекст предоставляет настроенного родителя, необязательные `View3D` и renderer, функции чтения позы, а также доступ к существующим корням и batch-lease. Он подходит для интеграций вроде диагностики или инструментов редактора. Читайте его из ресурса мира, пока мир активен. При сбросе или уничтожении мира контексты становятся неактивными и не попадают в снимок состояния.

Необязательный `Pixi3DFeatureOptions.focusBounds` — callback приложения. Интеграция может передать ему `Pixi3DBounds`, чтобы запросить кадрирование камеры. Пакет сам камеру не перемещает и не настраивает. Явно задайте `view`, `renderer` и `focusBounds`, если они нужны интеграции.

## Выбор

По умолчанию прямые корни `Container3D` и `Mesh3D` отправляют запрос выбора на `pointerdown`. Чтобы выбирать tap-жестом, задайте `selection.gesture` как `{ mode: 'tap', movementThresholdPx: 5 }`. Жест должен завершиться тем же указателем, которым начался, и остаться в пределах порога движения в CSS-пикселях. Перетаскивание, отмена и отпускание за пределами root подавляют запрос.

Передайте явный интерактивный объект в `selection.backgroundTarget`, чтобы tap на нём отправлял `Pixi3DSelectionClearRequest`. Адаптер не меняет `eventMode` и hit area. Всплывшее событие от ребёнка не очищает выбор, потому что его target отличается от настроенного фона.

`Pixi3DSelectionRequest` содержит точный GID сущности. Это только запрос. Приложение разрешает GID и само хранит состояние выбранных объектов. `Pixi3DSelectionClearRequest` отдельно запрашивает очистку этого состояния. Pointer event для `BatchedMesh3D` не сообщает индекс instance, поэтому выбор отдельного batch-slot недоступен.

## Очистка и batch

Удаление `Pixi3DView`, сущности, reset или dispose мира снимает listeners root и освобождает его display object. `setPixi3DVisual(entity, create, destroy?)` устанавливает фабрику. Необязательный callback `destroy` очищает ресурсы отдельного экземпляра. Фабрика должна вернуть root без parent.

`Pixi3DView` и `Pixi3DVisual` содержат runtime-ссылки и функции и не сериализуются. Для snapshot храните принадлежащий приложению сериализуемый prefab ID. Перед сохранением удалите runtime view и visual components, после загрузки создайте их заново через фабрики приложения.

Геометрия, материалы, текстуры и batch остаются ресурсами приложения. `Pixi3DBatchSlotPool` выделяет leases с проверкой поколения для одного `BatchedMesh3D`. Назначьте lease через `setPixi3DBatchSlot(entity, lease)`. Удаление сущности скрывает и освобождает только её текущий lease. Слоты синхронизируются feature или `createPixi3DBatchSyncSystem` в пользовательском pipeline.

Lease также предоставляет защищённые низкоуровневые операции `setGeometry`, `setMatrix`, `setVisible` и `readSnapshot`. Для lease сущности передавайте GID владельца. `readSnapshot` возвращает копию batch-local матрицы и состояние видимости, а геометрию включает только после её установки через этот lease. Устаревшие поколения и несовпадающий владелец безопасно отклоняются.

```ts
const pool = createPixi3DBatchSlotPool(batch);
const lease = pool.allocate();

if (lease) {
    setPixi3DBatchSlot(actor, lease);
}
// Держите pool, пока slots используются, затем вызовите pool.dispose().
```

Batch hit нельзя сопоставить с ECS-сущностью через этот пакет, так как событие не сообщает индекс instance.

## Частые проблемы

- Root скрыт, если отсутствует связанный компонент позиции. Проверьте descriptor и компоненты сущности.
- Изменение статической позы не появится до `markPixi3DDirty(entity)`. Используйте `Pixi3DDynamic`, если нужна синхронизация каждый render.
- Для очистки фона нужна интерактивная цель с подходящей hit area. Адаптер не настраивает эти свойства.
- При обработке запроса снова проверьте GID через `ecs.resolve`. Сущность могла быть удалена после отправки события.
- Hit по `BatchedMesh3D` не определяет slot. Для выбора slot нужен внешний hit-testing adapter приложения.

## Пример в браузере

Из корня workspace запустите `corepack pnpm --filter @forge-ecs/pixi-3d example:browser`. Dev server Vite 8 требует Node.js 24 и слушает `http://127.0.0.1:4179`. Демо показывает движение, интерполяцию, видимость, выбор, очистку фона и удаление. См. [входной файл browser demo](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi-3d/examples/browser/main.ts). Production bundle собирается командой `corepack pnpm --filter @forge-ecs/pixi-3d example:browser:build`.

## Справочник публичного API

| API                                                                                                                                                | Контракт                                                                                                                                                                                                                            |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createPixi3DFeature(options: Pixi3DFeatureOptions)`                                                                                               | Создаёт typed 3D, planar или custom-reader feature. `Pixi3DReadPose` и `Pixi3DMapPose` описывают пользовательские callbacks.                                                                                                        |
| `Pixi3DVisual`, `Pixi3DView`, `Pixi3DVisible`, `Pixi3DDynamic`, `Pixi3DDirty`                                                                      | Компоненты и tags фабрики, runtime-root, видимости, обновления каждый render и dirty-синхронизации. Helpers: `setPixi3DVisual`, `setPixi3DVisible`, `markPixi3DDirty`; `setPixi3DView` устанавливает root напрямую.                 |
| `createPixi3DCreateSystem(...)`, `createPixi3DSyncSystem(...)`, `createPixi3DBatchSyncSystem(...)`                                                 | Низкоуровневые фабрики систем для создания roots и синхронизации roots или batch slots.                                                                                                                                             |
| `mapLogicalXYToWorldXZ`, `planarAngleToYaw`, `clampPixi3DAlpha`, `shortestYawDelta`, `interpolatePixi3DPose`                                       | Helpers координат и интерполяции.                                                                                                                                                                                                   |
| `Pixi3DSelectionRequest`, `Pixi3DSelectionClearRequest`, `Pixi3DSelectionRequestData`, `Pixi3DSelectionClearRequestData`, `Pixi3DSelectionOptions` | Дескрипторы событий выбора, payload и настройки жеста/фоновой цели.                                                                                                                                                                 |
| `Pixi3DBatchSlot`, `Pixi3DBatchSlotData`, `Pixi3DBatchSlotLease`, `Pixi3DBatchSlotPool`, `createPixi3DBatchSlotPool`, `setPixi3DBatchSlot`         | Компонент, данные, lease, allocator и API назначения batch-slot.                                                                                                                                                                    |
| `Pixi3DRenderContexts`, `Pixi3DRenderContext`, `Pixi3DBounds`                                                                                      | Runtime-ресурс и контекст для интеграций с живыми корнями, batch-слотами, родителем, renderer или view. После удаления ресурса мира контексты становятся неактивными. `focusBounds` — callback камеры, предоставленный приложением. |

Формы позы — `Pixi3DPose`, `Pixi3DQuaternion`, `Pixi3DPosition`, `Pixi3DPlanarPosition`, `Pixi3DEulerRotation`, `Pixi3DPlanarRotation`, `Pixi3DScaleComponent`, `Pixi3DScale` и `Pixi3DWorldPosition`. Другие экспортируемые типы — `Pixi3DVisualData`, `Pixi3DViewData`, `Pixi3DVisibleData`, `Pixi3DCreationScope`, `Pixi3DDisplayObject` и `Pixi3DBatchSlotData`. Пакет повторно экспортирует только как types `BatchedMesh3D`, `Container3D`, `Destroy3DOptions`, `Matrix4`, `Mesh3D` и `PointData3D`. См. [объявления API](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi-3d/src/index.ts).
