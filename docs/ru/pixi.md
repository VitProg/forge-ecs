# Pixi: представления ECS-сущностей

Связывает ECS-сущности с объектами PixiJS 2D. Создание модели, её положение, видимость и удаление управляются через компоненты и системы; ссылка на Container или Sprite хранится непосредственно в PixiView.

## DevTools

Установите необязательный инспектор рендерера через `pnpm add -D @forge-ecs/devtools @forge-ecs/devtools-pixi`. Подключите его после создания мира в режиме разработки. Вкладка Scene показывает представления и слоты батча. Интеграции 2D и 3D обнаруживаются в мире.

```ts
if (import.meta.env.DEV) {
    const { attachDevtools } = await import('@forge-ecs/devtools-pixi');
    const connection = attachDevtools(ecs);

    import.meta.hot?.dispose(() => {
        connection.dispose();
    });
}
```

[DevTools](devtools.md) · [@forge-ecs/devtools-pixi](https://github.com/VitProg/forge-ecs-devtools/blob/main/packages/devtools-pixi/README.ru.md)

## Установка

```sh
pnpm add @forge-ecs/core @forge-ecs/pixi pixi.js
```

## Пример

```ts
import { component, createWorld } from '@forge-ecs/core';
import { Container } from 'pixi.js';
import { createPixiFeature, PixiVisual } from '@forge-ecs/pixi';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const ecs = createWorld();
const stage = new Container();

ecs.types.component(Position);
ecs.addFeature(
    createPixiFeature({
        parent: stage,
        readTransform(entity) {
            const position = entity.tryGet(Position);

            return position ? { x: position.x, y: position.y } : undefined;
        },
    }),
);
ecs.initialize();
const actor = ecs.newEntity()
    .set(Position, { x: 30, y: 40 })
    .set(PixiVisual, {
        create() {
            return new Container();
        },
    });

ecs.render(0);
actor.destroy();
ecs.dispose();
```

## Как это работает

PixiVisual задаёт фабрику модели, PixiView содержит живую ссылку, PixiVisible управляет видимостью. readTransform читает нужные компоненты сущности: Position и Rotation могут быть отдельными обычными или числовыми компонентами. По умолчанию системы выполняются в фазе ecs.render, независимо от игровой паузы.

## Границы ответственности

Удаление компонента или сущности, reset и dispose освобождают экземпляр и слушатели, сохраняя общие текстуры. По умолчанию корень визуала отправляет запрос выбора на `pointerdown`. Необязательный жест tap в `selection.gesture` требует совпадения указателя и движения в пределах порога в CSS-пикселях. Перетаскивание, отмена и отпускание за пределами объекта подавляют запрос. Порог по умолчанию — 5 CSS-пикселей.

Укажите явный интерактивный фон через `selection.backgroundTarget`, чтобы при tap на нём отправлялось событие `PixiSelectionClearRequest`. `PixiSelectionRequest` содержит точный GID сущности, который приложение может проверить через `ecs.resolve`. Оба события только передают запрос. Состоянием выбора владеет приложение, оно же решает, как применить или очистить выбор. Чистые модели Pixi находятся в отдельной библиотеке. Автоматическое восстановление представлений из snapshot пока не реализовано.

[Исходник примера](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi/examples/minimal.ts).

## Пример в браузере

Браузерное демо показывает создание Sprite, числовое перемещение, выбор указателем, переключение видимости и удаление сущности. Используется общая `Texture.WHITE` из PixiJS, чтобы показать, что очистка сущности сохраняет владение общей текстурой. Из корня workspace выполните:

```sh
pnpm --filter @forge-ecs/pixi example:browser
```

Откройте `http://127.0.0.1:4178`. Входной файл браузерного примера — [`main.ts`](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi/examples/browser/main.ts). Чтобы собрать браузерный пример для production, выполните `pnpm --filter @forge-ecs/pixi example:browser:build`.

Если игровая пауза останавливает ecs.update(), обработку выбора оставьте в кадровой фазе: отдельный receiver события можно читать из render-системы. Это сохраняет выбор объектов при остановленной симуляции.
