# 2D-представления PixiJS для ForgeECS

[История изменений](changelog/pixi.md)

`@forge-ecs/pixi` связывает сущности ForgeECS с корнями `Container` и `Sprite` из PixiJS 8. Для каждой сущности с `PixiVisual` пакет создаёт отдельный корень, синхронизирует его трансформацию и видимость с ECS, отправляет запросы выбора указателем и освобождает представление вместе с сущностью.

Установите пакет и его peer-зависимости из корня workspace:

```sh
pnpm add @forge-ecs/core@^0.5 @forge-ecs/pixi@^0.2 pixi.js@^8
```

## Из чего состоит представление сущности

Сущность хранит описание `PixiVisual`. Его callback `create` создаёт новый, ещё не присоединённый корень для этой сущности. При рендере feature сохраняет живой корень и callback очистки в `PixiView`. Необязательный компонент `PixiVisible` управляет отрисовкой. Если его нет, представление видно.

Фабрика — это способ создать объект, а `PixiView.root` — runtime-объект, которым владеет одна сущность. Не возвращайте один и тот же корень из фабрик разных сущностей. Общие текстуры можно переиспользовать, корни display tree должны быть отдельными. Feature владеет корнем и уничтожает его. Приложение владеет Pixi `Application`, stage, общими текстурами и собственным состоянием выбора.

## Полный пример

Пример создаёт Pixi-приложение, регистрирует привязку позиции и тег выбора, добавляет спрайт, выбирает его tap-жестом и очищает выбор по нажатию на фон stage.

```ts
import { all, component, createFeature, createWorld, tag } from '@forge-ecs/core';
import { Application, Sprite, Texture } from 'pixi.js';
import {
    createPixiFeature,
    PixiSelectionClearRequest,
    PixiSelectionRequest,
    PixiVisible,
    setPixiVisual,
} from '@forge-ecs/pixi';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const Selected = tag({ name: 'Selected' });
const app = new Application();
const world = createWorld();
const host = document.querySelector<HTMLElement>('#canvas');

if (!host) {
    throw new Error('Не найден HTML-элемент #canvas.');
}

await app.init({ resizeTo: host, background: '#18202b' });
host.appendChild(app.canvas);

// Для фонового выбора stage должен принимать события и иметь hit area.
app.stage.eventMode = 'static';
app.stage.hitArea = app.screen;

world.features.add(
    createFeature({
        registerTypes(ecs) {
            ecs.types.tag(Selected);
        },
    }),
);
world.features.add(
    createPixiFeature({
        parent: app.stage,
        position: Position,
        selection: {
            gesture: { mode: 'tap', movementThresholdPx: 5 },
            backgroundTarget: app.stage,
        },
    }),
);

function clearSelection() {
    world.query(all(Selected))
        .forEach((entity) => {
            return entity.delete(Selected);
        });
}

world.systems.addEventReceiver(PixiSelectionRequest, (request, ecs) => {
    clearSelection();
    const target = ecs.resolve(request.target);

    target?.setTag(Selected);
});
world.systems.addEventReceiver(PixiSelectionClearRequest, () => {
    clearSelection();
});

world.initialize();

const marker = world.newEntity()
    .set(Position, { x: 160, y: 120 });

setPixiVisual(marker, () => {
    const sprite = new Sprite(Texture.WHITE);

    sprite.anchor.set(0.5);
    sprite.width = 48;
    sprite.height = 48;
    sprite.tint = 0x66ccff;

    return sprite;
});
marker.set(PixiVisible, { visible: true });

app.ticker.add((ticker) => {
    const dt = Math.min(ticker.deltaMS / 1000, 0.05);

    world.update(dt);
    world.render(dt);
});

// Уничтожение сущности освобождает её корень. Dispose мира также снимает
// фоновые listeners. Само Pixi-приложение остаётся во владении приложения.
window.addEventListener('beforeunload', () => {
    marker.destroy();
    world.dispose();
    app.destroy();
});
```

Пример предполагает HTML-элемент вроде `<div id="canvas"></div>`. Интерактивный режим и hit area stage делают фон реальной целью для указателя. Параметр `backgroundTarget` указывает эту цель, но адаптер не настраивает её автоматически.

## Что происходит каждый кадр

1. Добавьте `createPixiFeature` в world до `world.initialize()`.
2. Установите сущности `PixiVisual`. Во время следующего render-pass feature вызовет фабрику, добавит возвращённый корень в `parent` и сохранит этот корень в `PixiView`.
3. Вызывайте `world.update(dt)` для логики симуляции, затем `world.render(dt)` для создания и синхронизации представлений. По умолчанию feature использует render-фазу.
4. Feature читает трансформации ECS и применяет их к готовым корням. После инициализации вызовите `world.render(0)`, если нужно создать представления без продвижения времени симуляции.
5. Удалите `PixiView` или уничтожьте сущность, чтобы освободить её корень и listeners.

В типизированной привязке обязателен `position` с конечными числовыми `x` и `y`. Необязательный `rotation` читает числовой `angle` в радианах. Необязательный `scale` читает числовые `x` и `y`. Подходят обычные и numeric-компоненты. Если позиция отсутствует или некорректна, представление скрывается при синхронизации. Компонент `PixiVisible` также может явно задавать видимость. Для другой структуры данных используйте `readTransform(entity)` и возвращайте `{ x, y, rotation?, scale? }` либо `undefined`.

## Состоянием выбора управляет приложение

Picking включён по умолчанию. Корень сущности отправляет `PixiSelectionRequest` с точным `EntityGID`. По умолчанию жест — `pointerdown`. Чтобы требовать tap, задайте `selection.gesture: { mode: 'tap' }`. Порог перемещения по умолчанию — 5 CSS-пикселей. Отмена жеста, отпускание указателя за пределами корня или перемещение выше порога подавляют запрос. `picking: false` отключает запросы для сущностей и фона.

Чтобы очищать выбор, передайте интерактивный Pixi-объект в `selection.backgroundTarget`. Его собственный жест отправит отдельное событие `PixiSelectionClearRequest` с пустым payload. Адаптер не меняет `eventMode` или `hitArea` цели. Событие, всплывшее от дочернего элемента, не очищает выбор, поскольку `event.target` остаётся дочерним элементом.

Оба события являются запросами. Они не выбирают и не снимают выбор автоматически и не хранят ECS-сущности. Разрешите `request.target` через текущий world, обновите принадлежащий приложению компонент или состояние и отдельно обработайте запрос очистки. В игре на паузе обрабатывайте запрос receiver-ом или фазой, которая продолжает выполняться.

## Владение и очистка

Фабрика должна вернуть корень без родителя. Feature добавит его в контейнер и сохранит в `PixiView`. Удаление `PixiView`, уничтожение сущности, `world.reset()` и завершение `world.dispose()` освобождают корень и снимают его pointer listeners. Родительский контейнер остаётся во владении приложения.

Стандартная очистка уничтожает корень и его дочерние элементы, сохраняя общие текстуры и их источники. Если у корня есть дополнительные ресурсы конкретного экземпляра, передайте callback `destroy` в `setPixiVisual`. Общими текстурами и прочими общими ресурсами управляет их текущий владелец. Фабрика, которая может завершиться ошибкой после частичного создания display tree, может вызвать `scope.track(root, cleanup)`, чтобы feature освободила отслеживаемые корни при ошибке.

Фабрики и Pixi-объекты — runtime-значения. Автоматически восстановить их из snapshot нельзя. Для save/load храните принадлежащий приложению стабильный prefab ID, удаляйте `PixiView` и `PixiVisual` перед сохранением, затем разрешайте ID и вызывайте `setPixiVisual` после загрузки. Новый корень появится на следующем render-pass.

## Частые ошибки

- Возвращать один `Container` или `Sprite` для нескольких сущностей. Каждой сущности нужен свой корень.
- Возвращать корень, уже присоединённый к другому контейнеру. Фабрика возвращает корень без parent.
- Ожидать очистку выбора без `selection.backgroundTarget` или без интерактивности и hit area у фоновой цели.
- Ожидать, что адаптер сам изменит компонент `Selected`. Он только отправляет события, а состоянием выбора управляет приложение.
- Не регистрировать tag или компонент через feature до инициализации мира.
- Вызывать только `world.update(dt)`. По умолчанию системы представлений работают в `world.render(dt)`.
- Считать `PixiVisual` сериализуемой моделью. В нём runtime-callbacks. Для snapshot нужны ID приложения и повторная привязка.

## Контекст рендеринга (0.2.1)

`createPixiFeature` может опубликовать активный контекст 2D-представлений для необязательных диагностических интеграций. Передайте PixiJS `renderer`, если интеграции нужны сведения о canvas. Передайте `focusBounds(bounds)`, если приложение хочет делегировать явный запрос кадрирования своему контроллеру камеры или viewport. Адаптер не создаёт камеру и не управляет ей.

Resource мира `PixiRenderContexts` содержит runtime-only значения типа `PixiRenderContext`. Контекст описывает родительский контейнер, reader трансформаций, необязательный renderer и callback фокусировки, а также функции для поиска и перечисления живых корней сущностей. Общий symbol-маркер `FORGE_RENDER_CONTEXTS` позволяет интеграциям обнаруживать контексты рендеринга разных adapters. Контексты не являются данными snapshot и становятся неактивными при удалении owning resource. Это необязательная поверхность наблюдения и координатного отображения. Обычная feature по-прежнему создаёт и синхронизирует представления.

## Публичный API

| Экспорт                                                            | Назначение                                                                                                                                                                       |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createPixiFeature(options)`                                       | Регистрирует компоненты представлений, события выбора и системы создания/синхронизации. Принимает типизированные `position`/`rotation`/`scale` или явный reader `readTransform`. |
| `PixiVisual`, `PixiView`, `PixiVisible`                            | Компоненты фабрики, живого корня сущности и необязательной видимости.                                                                                                            |
| `setPixiVisual(entity, create, destroy?)`                          | Задаёт фабрику и необязательный callback очистки ресурсов конкретного экземпляра.                                                                                                |
| `destroyPixiView(entity)`                                          | Удаляет представление через обычный путь очистки.                                                                                                                                |
| `PixiSelectionRequest`, `PixiSelectionClearRequest`                | Дескрипторы событий выбора сущности по точному GID и очистки состояния выбора приложения.                                                                                        |
| `createPixiCreateSystem`, `createPixiSyncSystem`                   | Низкоуровневые фабрики систем для пользовательского расписания ECS.                                                                                                              |
| `createPointerSelectionGesture`                                    | Общий helper жеста из подпути `@forge-ecs/pixi/pointer-selection`.                                                                                                               |
| `PixiRenderContexts`, `PixiRenderContext`, `FORGE_RENDER_CONTEXTS` | Необязательный runtime resource, тип 2D-контекста и общий marker обнаружения.                                                                                                    |

Также экспортируются типы `PixiFeatureOptions`, `PixiFeatureBaseOptions`, `PixiSelectionOptions`, `PixiVisualData`, `PixiViewData`, `PixiVisibleData`, `PixiSelectionRequestData`, `PixiSelectionClearRequestData`, `PixiTransform`, `PixiPosition2D`, `PixiRotation2D`, `PixiScale2D`, `PixiRenderContext`, `PixiCreationScope`, `PixiDisplayObject` и типы pointer selection. `Container`, `Sprite` и `Renderer` доступны только для типов. См. [README пакета](https://github.com/VitProg/forge-ecs/tree/main/packages/pixi#readme) и [объявления исходного API](https://github.com/VitProg/forge-ecs/tree/main/packages/pixi/src).

## Браузерный пример

Из корня workspace запустите `pnpm --filter @forge-ecs/pixi example:browser` и откройте `http://127.0.0.1:4178`. Пример в браузере показывает движение сущностей, управление видимостью, выбор tap-жестом, очистку фоном и удаление. Production bundle собирается командой `pnpm --filter @forge-ecs/pixi example:browser:build`.
