# Pixi: трёхмерные представления

Связывает ECS-сущности с моделями @pixi/3d. Подходит для городов, транспорта и других 3D-сцен: логика хранится в компонентах, графические объекты — в типизированных ссылках Pixi3DView.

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
pnpm add @forge-ecs/core @forge-ecs/pixi-3d pixi.js @pixi/3d
```

## Пример

```ts
import { component, createWorld } from '@forge-ecs/core';
import { Container3D } from '@pixi/3d';
import {
    createPixi3DFeature,
    mapLogicalXYToWorldXZ,
    Pixi3DDynamic,
    Pixi3DVisual,
} from '@forge-ecs/pixi-3d';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const parent = new Container3D();
const ecs = createWorld();

ecs.types.component(Position);
ecs.addFeature(
    createPixi3DFeature({
        parent,
        readPose(entity) {
            return entity.tryGet(Position);
        },
        getAlpha() {
            return 1;
        },
        mapPose: mapLogicalXYToWorldXZ,
    }),
);
ecs.initialize();
const actor = ecs.newEntity()
    .set(Position, { x: 2, y: 3 })
    .setTag(Pixi3DDynamic)
    .set(Pixi3DVisual, {
        create() {
            return new Container3D();
        },
    });

ecs.render(0);
actor.destroy();
ecs.dispose();
```

## Пример в браузере

Браузерное демо показывает движение, выбор указателем, переключение видимости, удаление сущностей и интерполяцию позы. Из корня workspace запустите `corepack pnpm --filter @forge-ecs/pixi-3d example:browser`. Для dev-сервера на Vite 8 требуется Node.js 24; сервер доступен по адресу `http://127.0.0.1:4179`. Входной файл браузерного примера — [`main.ts`](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi-3d/examples/browser/main.ts). Чтобы собрать production-версию браузерного примера, выполните `corepack pnpm --filter @forge-ecs/pixi-3d example:browser:build`.

## Выбор

По умолчанию корень 3D-визуала отправляет запрос выбора на `pointerdown`. Необязательный жест tap в `selection.gesture` требует совпадения указателя и движения в пределах порога в CSS-пикселях. Перетаскивание, отмена и отпускание за пределами объекта подавляют запрос. Порог по умолчанию — 5 CSS-пикселей.

Укажите явный интерактивный 3D-фон через `selection.backgroundTarget`, чтобы при tap на нём отправлялось событие `Pixi3DSelectionClearRequest`. `Pixi3DSelectionRequest` содержит точный GID сущности, который приложение может проверить через `ecs.resolve`. Эти события только передают запросы. Состоянием выбора владеет приложение, оно же решает, как применить или очистить выбор.

## Координаты и плавное движение

mapLogicalXYToWorldXZ отображает логические x/y на землю x/z, height задаёт высоту. yaw — угол движка вокруг вертикальной оси. Для направления Rotation.angle в логической плоскости используйте planarAngleToYaw: положительный поворот XY соответствует отрицательному yaw при модели, направленной вдоль +X.

Передайте readPreviousPose и getAlpha, чтобы система интерполировала положение и кратчайший поворот между тиками. Pixi3DDynamic включает обновление каждый кадр. Статичные объекты синхронизируются при создании и после markPixi3DDirty; setPixi3DVisible также помечает изменение.

## Владение моделями и batching

Удаление Pixi3DView освобождает экземпляр, сохраняя общую геометрию и материалы. Runtime-ссылки не сериализуются и не должны копироваться как обычные игровые данные: копируйте описание модели и создавайте новое представление.

Для BatchedMesh3D используется отдельная lease слота. Удаление сущности освобождает только свой слот. Старое поколение lease не должно скрывать нового владельца или менять его матрицу; общий batch и ресурсы принадлежат приложению.

## Независимые фабрики моделей

Готовые дома, деревья, скамейки, фонари, остановки, машины и автобусы разрабатываются в отдельной библиотеке Pixi Procedural без зависимости от ECS. Для связи её моделей с сущностями используется этот мост.

[Pixi Procedural](https://github.com/VitProg/pixi-procedural).
