# @forge-ecs/pixi-3d

[История изменений](CHANGELOG.ru.md)

`@forge-ecs/pixi-3d` связывает сущности ForgeECS с 3D-объектами PixiJS. Игровые данные остаются в компонентах ECS, а адаптер создаёт и обновляет для визуальных сущностей корни сцены PixiJS.

## Как устроен мост

**Сущность** — игровой объект. Её компоненты хранят позицию, вращение, масштаб и состояние игры. `Pixi3DVisual` содержит фабрику display-объекта для этой сущности. `Pixi3DView` — runtime-ссылка на созданный `Container3D` или `Mesh3D`. Системы feature создают и синхронизируют view в расписании ECS.

Адаптер владеет созданным корнем сцены и его listeners. Приложение продолжает владеть игровым состоянием, PixiJS application и общей геометрией или материалами.

## Установка

Peer requirements пакета — ForgeECS Core `^0.5.0`, PixiJS `^8.24.0` и `@pixi/3d` `^0.2.1`. Пакет использует `@forge-ecs/pixi` `^0.2.1` как dependency.

```sh
pnpm add @forge-ecs/core@^0.5.0 @forge-ecs/pixi-3d@^0.2.1 pixi.js@^8.24.0 @pixi/3d@^0.2.1
```

## Первая сцена

Feature связывает компоненты ECS с родительским `Container3D`. В примере логическая 2D-позиция отображается на плоскость земли. Фабрика mesh получает позицию сущности, а host application управляет canvas и циклом рендеринга.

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

`createPixi3DFeature` регистрирует переданные ему дескрипторы компонентов. Сначала добавьте features, затем вызовите `world.initialize()`. Visual можно добавить до или после инициализации. На следующем render-pass система создаст root и применит позу сущности. Геометрия и материал в примере — общие ресурсы приложения, поэтому очистка view их не уничтожает.

## Режимы преобразования

Для позиции в 3D-пространстве передайте компонент с числовыми полями `x`, `y` и `z`. Необязательный компонент rotation может содержать углы Эйлера XYZ в радианах или quaternion с `x`, `y`, `z` и `w`. Необязательный scale содержит числовые XYZ и по умолчанию равен `(1, 1, 1)`.

Для логических координат игры в 2D передайте компонент с числовыми `x` и `y` вместе с `plane: 'xz'`. Адаптер отображает эти значения на мировые X и Z. Необязательный компонент `height` с одноимённым числовым полем задаёт мировую Y. В planar-режиме rotation содержит `angle` в радианах. Для преобразований экспортируются `mapLogicalXYToWorldXZ` и `planarAngleToYaw`.

Подходят обычные и numeric-компоненты ForgeECS. В режиме типизированных bindings можно задать дескрипторы предыдущего кадра через `previousPosition`, `previousRotation`, `previousScale` и `previousHeight`. Тогда `world.render(alpha)` передаёт alpha интерполяции. Добавьте сущности tag `Pixi3DDynamic`, чтобы синхронизировать их при каждом render. Статические сущности синхронизируются при создании и после `markPixi3DDirty(entity)`.

Если структура данных приложения не подходит для стандартных компонентов, используйте custom-reader режим. В нём вместе задаются `readPose`, `getAlpha` и `mapPose`, а `readPreviousPose` необязателен. `Pixi3DPose` описывает логическую позу, `Pixi3DWorldPosition` — преобразованную позицию в мировых координатах.

## Видимость

View видим, если у сущности нет `Pixi3DVisible`. Вызов `setPixi3DVisible(entity, false)` записывает видимость и помечает статическую view для синхронизации. Передайте `true`, чтобы снова показать объект. Для динамической сущности feature применит видимость при следующей синхронизации render.

## Контекст рендеринга во время работы

После инициализации `createPixi3DFeature` добавляет `Pixi3DRenderContext` в ресурс мира `Pixi3DRenderContexts`. Этот runtime-контекст предоставляет настроенного родителя, необязательные `View3D` и renderer, функции чтения позы, а также доступ к существующим корням и batch-lease. Он предназначен для интеграций, например диагностики и инструментов редактора. Читайте его из ресурса мира, пока мир активен. При сбросе или уничтожении мира контексты помечаются неактивными, они не входят в снимки состояния.

Необязательный `Pixi3DFeatureOptions.focusBounds` — callback приложения, которому интеграция может передать `Pixi3DBounds` для запроса кадрирования камеры. Пакет сам камеру не перемещает и не настраивает. Явно передайте `view`, `renderer` и `focusBounds`, если они нужны интеграции.

## Выбор принадлежит приложению

По умолчанию прямые корни `Container3D` и `Mesh3D` отправляют запрос выбора на `pointerdown`. Чтобы использовать tap, задайте `selection.gesture` как `{ mode: 'tap', movementThresholdPx: 5 }`. Жест должен начаться и завершиться тем же указателем, а перемещение должно остаться в пределах порога CSS-пикселей. Перетаскивание, отмена и отпускание за пределами root подавляют запрос.

Передайте явный интерактивный объект сцены через `selection.backgroundTarget`, чтобы при tap на нём получить `Pixi3DSelectionClearRequest`. Адаптер не меняет `eventMode` и hit area цели. Всплывшее событие от дочернего объекта не очищает выбор, потому что его target не равен настроенному фону.

`Pixi3DSelectionRequest` содержит точный `EntityGID`. Событие само ничего не выбирает и не удерживает ссылку на сущность. Обработайте GID, проверьте его через `ecs.resolve` и измените принадлежащее приложению состояние выбора. Запрос очистки обработайте отдельно. Для `BatchedMesh3D` pointer event не сообщает индекс instance, поэтому выбор отдельного batch-slot не предоставляется.

## Очистка и владение ресурсами

Удаление `Pixi3DView`, сущности, reset или dispose мира снимает listeners корня и освобождает его display object. `setPixi3DVisual(entity, create, destroy?)` устанавливает описание фабрики. Необязательный callback `destroy` очищает ресурсы конкретного экземпляра. Фабрика должна вернуть root без parent.

`Pixi3DView` и `Pixi3DVisual` содержат runtime-ссылки и функции фабрик. Они не сериализуются. Для snapshot храните принадлежащий приложению сериализуемый prefab identifier. Перед сохранением удалите runtime view и visual components. После загрузки создайте новые visuals через фабрики приложения. Leases batch-slot тоже нужно распределить заново.

Общая геометрия, материалы, текстуры и batch принадлежат владельцу этих ресурсов. Удаление сущности освобождает только её root или текущий lease slot. Клонирование visual descriptor не копирует live view или batch lease.

## Batch slots

`Pixi3DBatchSlotPool` распределяет leases с проверкой поколения для одного `BatchedMesh3D`. Назначьте lease сущности через `setPixi3DBatchSlot`. Feature синхронизирует принадлежащие сущностям slots вместе с direct roots. Освобождайте pool по политике ресурсов host-приложения. Удаление сущности скрывает и освобождает только актуальный lease этой сущности.

Lease предоставляет защищённые низкоуровневые операции `setGeometry`, `setMatrix`, `setVisible` и `readSnapshot`. Для lease сущности передавайте GID владельца. `readSnapshot` возвращает копию batch-local матрицы и состояние видимости, а геометрию включает только после её установки через этот lease. Устаревшее поколение и несовпадающий владелец безопасно отклоняются.

```ts
const pool = createPixi3DBatchSlotPool(batch);
const lease = pool.allocate();

if (lease) {
    setPixi3DBatchSlot(actor, lease);
}
// Держите pool, пока его slots используются, затем вызовите pool.dispose().
```

Batch, его geometry и material остаются ресурсами приложения. Выбор batch-slot недоступен, потому что pointer event не сообщает индекс instance.

## Частые проблемы

- Root отсутствует или скрыт, если нет компонента позиции или фабрика вернула display object, уже подключённый к другому parent.
- Изменение статической позы не видно до `markPixi3DDirty(entity)`. Добавляйте `Pixi3DDynamic` только для синхронизации каждый render.
- Tap по фону не очищает выбор, если настроенная цель не интерактивна или её hit area не покрывает нужную поверхность. Адаптер не настраивает эти свойства.
- `ecs.resolve(request.target)` возвращает отсутствие сущности, если запрос обработан после её удаления. При обработке всегда проверяйте GID.
- Pointer hit по `BatchedMesh3D` нельзя сопоставить с ECS-сущностью средствами этого пакета. Для выбора slot нужен отдельный hit-testing adapter приложения.

## Пример в браузере

Из корня workspace запустите:

```sh
corepack pnpm --filter @forge-ecs/pixi-3d example:browser
```

Для Vite 8 в browser-примере нужен Node.js 24. Сервер слушает `http://127.0.0.1:4179`. Демо показывает движение, интерполяцию, видимость, выбор, очистку фона и удаление. Входной файл — [`main.ts`](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi-3d/examples/browser/main.ts). Production bundle собирается командой `corepack pnpm --filter @forge-ecs/pixi-3d example:browser:build`.

## Справочник публичного API

| Экспорт                                                                                                                                            | Назначение                                                                                                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createPixi3DFeature(options: Pixi3DFeatureOptions)`                                                                                               | Создаёт typed 3D, planar `plane: 'xz'` или custom-reader feature. `Pixi3DReadPose` и `Pixi3DMapPose` описывают пользовательские callbacks.                                                                                                  |
| `Pixi3DVisual`, `Pixi3DView`, `Pixi3DVisible`, `Pixi3DDynamic`, `Pixi3DDirty`                                                                      | Компоненты и tags фабрики, runtime-root, видимости, обновления каждый render и одноразовой dirty-синхронизации. Helpers: `setPixi3DVisual`, `setPixi3DVisible`, `markPixi3DDirty`; `setPixi3DView` — низкоуровневая установка runtime-root. |
| `createPixi3DCreateSystem(...)`, `createPixi3DSyncSystem(...)`, `createPixi3DBatchSyncSystem(...)`                                                 | Низкоуровневые фабрики систем для создания roots и синхронизации direct roots и batch slots.                                                                                                                                                |
| `mapLogicalXYToWorldXZ`, `planarAngleToYaw`, `clampPixi3DAlpha`, `shortestYawDelta`, `interpolatePixi3DPose`                                       | Helpers координат и интерполяции.                                                                                                                                                                                                           |
| `Pixi3DSelectionRequest`, `Pixi3DSelectionClearRequest`, `Pixi3DSelectionRequestData`, `Pixi3DSelectionClearRequestData`, `Pixi3DSelectionOptions` | Дескрипторы событий выбора, типы payload и настройки жеста/фоновой цели.                                                                                                                                                                    |
| `Pixi3DBatchSlot`, `Pixi3DBatchSlotData`, `Pixi3DBatchSlotLease`, `Pixi3DBatchSlotPool`, `createPixi3DBatchSlotPool`, `setPixi3DBatchSlot`         | Компонент, данные, lease, allocator и API назначения batch-slot.                                                                                                                                                                            |
| `Pixi3DRenderContexts`, `Pixi3DRenderContext`, `Pixi3DBounds`                                                                                      | Runtime-ресурс и контекст для интеграций, которым нужны живые корни, batch-слоты, родитель, renderer или view. После удаления ресурса мира контексты становятся неактивными. `focusBounds` — callback камеры, предоставленный приложением.  |

Формы позы — `Pixi3DPose`, `Pixi3DQuaternion`, `Pixi3DPosition`, `Pixi3DPlanarPosition`, `Pixi3DEulerRotation`, `Pixi3DPlanarRotation`, `Pixi3DScaleComponent`, `Pixi3DScale` и `Pixi3DWorldPosition`. Типы фабрики — `Pixi3DFeatureOptions`, `Pixi3DVisualData`, `Pixi3DViewData`, `Pixi3DVisibleData` и `Pixi3DCreationScope`. `Pixi3DDisplayObject` означает `Container3D | Mesh3D`. Пакет повторно экспортирует только как types `BatchedMesh3D`, `Container3D`, `Destroy3DOptions`, `Matrix4`, `Mesh3D` и `PointData3D`. См. [объявления API](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi-3d/src/index.ts).

## Необязательная подсветка диагностики

Контекст рендера предоставляет ленивый callback `createInspectionHighlight`. Для собственного контекста можно вызвать `createPixi3DInspectionHighlight(parent)`. Передавайте в `update` узел или актуальную аренду batch-слота, затем вызывайте `clear` или `dispose` после инспекции.

Контур использует расширенную геометрию с проверкой глубины и мягким внешним слоем. Геометрия остаётся общей, игровые материалы не изменяются. Для плоской, деформированной, billboard-геометрии, сдвига осей и неподдерживаемых материалов прямых узлов `update` возвращает false, позволяя показать экранную подсветку.
