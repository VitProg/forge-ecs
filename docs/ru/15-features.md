# Модули логики и запуск мира

[Полное руководство](index.md) · API **0.5.0**

Feature объединяет типы, state, сервисы и системы одной части приложения, например движения, боя или интерфейса. Используйте feature, когда эти части нужно регистрировать вместе при запуске мира. Это модуль логики, а не сцена и не рендерер. При bootstrap сначала проходят все этапы регистрации, затем инициализируются системы.

```ts
// doc-check: features
import { all, component, createFeature, createWorld } from '@forge-ecs/core';

const Position = component(() => {
    return { x: 0 };
});
const MovementFeature = createFeature({
    registerTypes(ecs) {
        ecs.types.component(Position);
    },
    registerSystems(ecs) {
        ecs.systems.addUpdate((dt, current) => {
            current.query(all(Position))
                .forEachStableComponents((position) => {
                    position.x += dt;
                });
        });
    },
});
const ecs = createWorld()
    .addFeature(MovementFeature);

ecs.initialize();

const entity = ecs.newEntity()
    .ensure(Position);

ecs.update(1);

if (entity.read(Position).x !== 1) {
    throw new Error('Feature bootstrap failed');
}

ecs.dispose();
```

`ecs.addFeature(feature)` и `ecs.features.add(feature)` регистрируют descriptor, созданный через `createFeature`. Его hooks необязательны:

1. registerTypes — компоненты/tags/Multi/relations.
2. registerState — типизированные state descriptors.
3. registerServices — ресурсы и адаптеры.
4. registerSystems — стадии и receivers.

Bootstrap проходит **все features по каждому этапу**: сначала types всех, затем state всех, services всех, systems всех, после этого init систем. Сервис может получить state другой feature независимо от порядка их registerServices, если state зарегистрирован на своём этапе. Сложные зависимости сервисов на сервисы всё равно требуют явного порядка/разделения ответственности.

Feature descriptor определяется identity самого объекта. Один и тот же descriptor нельзя дважды добавить в один World, но его можно использовать в другом World. Изменяемые runtime-данные каждого мира храните в state, resources или контекстах систем. Динамическое добавление и удаление features после initialize не реализованы.

Feature descriptor описывает setup и не владеет lifecycle state отдельного мира. Hooks очистки принадлежат системам, state и owned resources. Ошибка bootstrap приводит к dispose мира с попыткой cleanup.

## Passes bootstrap и контракты расширения

Каждый заданный hook получает тот же `World`. Реестр вызывает `registerTypes` у всех features, затем `registerState`, потом `registerServices` и в конце `registerSystems`. После этого `SystemRegistry.initialize()` создаёт контексты систем и вызывает их `init`. Это четыре общих прохода, а не четыре callback одного feature подряд.

Из этого порядка следуют практические границы.

- `registerTypes` объявляет component, tag, Multi и relation descriptors. Он должен завершить схему до `world.initialize()` и не создавать entities.
- `registerState` регистрирует state descriptors и их instances в реестре state мира. Любой service pass уже увидит зарегистрированные state всех features.
- `registerServices` строит service adapters и кладёт их через `world.setResource`. Все services предыдущих feature могут быть зарегистрированы в этом pass, но порядок всё ещё определяется порядком features. Не стройте скрытую циклическую зависимость между сервисами.
- `registerSystems` только добавляет системы в registry. К моменту их `init` все service passes уже завершились.

Регистрируйте общие контракты в общей или владеющей ими feature, а потребителей связывайте через descriptor event или типизированный service. Например, feature движения может отправить `DamageRequested`, а feature здоровья подписаться и обновить свой state. Тогда отправитель знает только payload события, а не конкретный класс здоровья. Если consumer-у требуется синхронный результат, используйте service с явным методом.

Feature descriptor можно подключить к нескольким мирам. В одном World один и тот же descriptor добавляется только один раз. Настраиваемого string ID и кэша экземпляров feature нет. После начала initialize динамическое добавление запрещено.

Если pass или system init завершился ошибкой, `World.initialize()` запускает `World.dispose()` и повторно выдаёт исходную ошибку. Очистка проходит по lifecycle систем, state и owned resources. У feature нет hook-а rollback для частично выполненного `registerServices`. Для ресурсов с побочными эффектами используйте descriptor `onDelete` и world ownership либо делайте регистрацию безопасной при частичном bootstrap.

## Сервис, событие и state через две features

```ts
// doc-check: arch-feature-service-event-state
import { createFeature, createWorld, event, resource, state } from '@forge-ecs/core';

const addPoints = event<{ amount: number }>();
const pointsService = resource<{
    request(amount: number): void;
}>();
const pointsState = state({
    stableId: 'game.points',
    createData() {
        return { total: 0 };
    },
    actions(context) {
        return {
            add(amount: number) {
                context.set('total', context.read().total + amount);
            },
        };
    },
});
const PointsFeature = createFeature({
    registerState(ecs) {
        ecs.state.register(pointsState);
    },
    registerSystems(ecs) {
        ecs.systems.addEventReceiver(addPoints, (payload, current) => {
            current.state.get(pointsState)
                .actions.add(payload.amount);
        });
    },
});
const PointsServiceFeature = createFeature({
    registerServices(ecs) {
        ecs.setResource(pointsService, {
            request(amount) {
                ecs.sendEvent(addPoints, { amount });
            },
        });
    },
});
const ecs = createWorld()
    .addFeature(PointsServiceFeature)
    .addFeature(PointsFeature);

ecs.initialize();

const display = ecs.registerEventReceiver(pointsState.changedEvent);

ecs.getResource(pointsService)
    .request(4);
ecs.update(0);

let shownTotal = -1;

display.forEach((record) => {
    shownTotal = record.value.state.read().total;
});

if (shownTotal !== 4) {
    throw new Error('Feature passes must register state before services');
}

display.dispose();
ecs.dispose();
```

Порядок добавления здесь намеренно размещает service feature раньше state feature. Все state registrations проходят до service pass, поэтому service может отправить request после bootstrap. Команда проходит через event, state изменяется в receiver-системе, а world update barrier публикует его changed event для display receiver. Feature-ы не обращаются к классам друг друга.

---

[← Системы и порядок выполнения](14-systems.md) · [Оглавление](index.md) · [Состояние →](16-state.md)
