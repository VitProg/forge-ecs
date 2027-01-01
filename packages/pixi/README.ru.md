# @forge-ecs/pixi

[История изменений](CHANGELOG.ru.md)

Версия 0.2.1 пакета `@forge-ecs/pixi` связывает сущности ForgeECS 0.5 с корнями `Container` и `Sprite` из PixiJS 8. Передайте сущности описание фабрики, и feature создаст display root, синхронизирует трансформацию и видимость, отправит запросы выбора указателем и очистит объект вместе с жизненным циклом сущности. Пакет также предоставляет runtime-контекст рендеринга для необязательных диагностических интеграций.

## Установка

```sh
pnpm add @forge-ecs/core@^0.5 @forge-ecs/pixi@^0.2 pixi.js@^8
```

## Представление за несколько шагов

Создайте Pixi-приложение и world, затем до инициализации добавьте `createPixiFeature`. Feature связывает сущности с выбранным родительским контейнером и читает стандартную форму 2D-трансформации из ECS-компонентов.

```ts
import { component, createWorld } from '@forge-ecs/core';
import { Application, Sprite, Texture } from 'pixi.js';
import { createPixiFeature, setPixiVisual } from '@forge-ecs/pixi';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const app = new Application();
const world = createWorld();

await app.init({ background: '#18202b' });
document.body.appendChild(app.canvas);

world.features.add(createPixiFeature({ parent: app.stage, position: Position }));
world.initialize();

const entity = world.newEntity()
    .set(Position, { x: 120, y: 80 });

setPixiVisual(entity, () => {
    const sprite = new Sprite(Texture.WHITE);

    sprite.anchor.set(0.5);
    sprite.width = 48;
    sprite.height = 48;

    return sprite;
});

app.ticker.add((ticker) => {
    const dt = ticker.deltaMS / 1000;

    world.update(dt);
    world.render(dt);
});

window.addEventListener('beforeunload', () => {
    world.dispose();
    app.destroy();
});
```

Описание `PixiVisual` — фабрика, а `PixiView` хранит живой корень, созданный по этому описанию. Каждой сущности нужен свой корень без родителя. Общую текстуру вроде `Texture.WHITE` можно переиспользовать. Компонент `PixiVisible` управляет отрисовкой и по умолчанию считается включённым, если компонента нет.

`position` должен содержать числовые `x` и `y`. Необязательный `rotation` читает `angle` в радианах, а `scale` — `x` и `y`. При отсутствующей или некорректной позиции корень скрывается во время синхронизации. Если структура компонентов другая, используйте `readTransform`. По умолчанию создание и синхронизация представлений выполняются в `world.render(dt)`.

## Выбор указателем

Picking включён по умолчанию. Корень сущности отправляет `PixiSelectionRequest` с точным `EntityGID`. По умолчанию выбор происходит по `pointerdown`. Чтобы требовать tap, передайте `selection: { gesture: { mode: 'tap' } }`. Жест должен начаться и завершиться тем же указателем в пределах порога перемещения 5 CSS-пикселей. Отмена, отпускание за пределами корня и перетаскивание подавляют запрос.

Для очистки выбора передайте интерактивный объект в `selection.backgroundTarget`. Его собственный жест отправит `PixiSelectionClearRequest` с пустым payload. Адаптер не меняет `eventMode` или `hitArea`, а всплывшее событие от ребёнка не очищает выбор. Приложение разрешает запросы выбора, хранит выбранное состояние и обрабатывает запрос очистки. `picking: false` отключает оба вида запросов.

## Жизненный цикл и владение

Удаление `PixiView`, уничтожение сущности, `world.reset()` и завершение `world.dispose()` освобождают корень и снимают его pointer listeners. Родительский контейнер и общие ресурсы остаются во владении приложения. Стандартная очистка уничтожает корень вместе с дочерними узлами, сохраняя общие текстуры и их источники. Если модель конкретной сущности владеет дополнительными ресурсами, передайте третий аргумент `destroy` в `setPixiVisual`.

Фабрики и корни Pixi — runtime-объекты, поэтому snapshot не восстанавливает их автоматически. Для save/load храните стабильный prefab ID во владении приложения, удаляйте `PixiView` и `PixiVisual` перед сохранением, а после загрузки найдите фабрику по ID и снова вызовите `setPixiVisual`.

## Основной API

- `createPixiFeature` добавляет типизированную привязку трансформаций и системы жизненного цикла представлений. Используйте `position`, необязательные `rotation` и `scale` либо явный режим `readTransform`.
- `PixiVisual`, `PixiView` и `PixiVisible` описывают фабрику, живой корень и необязательную видимость.
- `setPixiVisual` устанавливает фабрику сущности. `destroyPixiView` явно удаляет её живое представление.
- `PixiSelectionRequest` и `PixiSelectionClearRequest` — запросы. Они не владеют состоянием выбора приложения.
- `createPixiCreateSystem` и `createPixiSyncSystem` доступны для собственного расписания систем.
- `createPointerSelectionGesture` экспортируется из `@forge-ecs/pixi/pointer-selection`.

## Контекст рендеринга

`createPixiFeature` регистрирует принадлежащий world runtime-ресурс `PixiRenderContexts`. Каждый `PixiRenderContext` описывает родительский контейнер 2D-feature, reader трансформаций, поиск и перечисление живых корней, а также необязательные PixiJS `renderer` и callback `focusBounds(bounds)`, принадлежащий приложению. Передайте `renderer` или `focusBounds` в options feature, если они нужны диагностической интеграции. Callback получает `{ x, y, width, height }`. Адаптер не владеет камерой и не решает, как выполнять кадрирование. Общий symbol-маркер `FORGE_RENDER_CONTEXTS` используется для обнаружения контекстов разных adapters. Контексты работают только во время выполнения и становятся неактивными при удалении owning resource.

Полный разбор, пример обработки событий и перечень экспортов приведены в [руководстве по PixiJS 2D](https://forge-ecs.vikbite.eu/pixi). Исходник [браузерного примера](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi/examples/browser/main.ts) показывает дополнительные сценарии.
