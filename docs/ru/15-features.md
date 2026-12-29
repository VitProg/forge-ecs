# Модули логики и запуск мира

[Полное руководство](index.md) · API **0.4.0**

Feature объединяет типы, state, сервисы и системы одной части приложения, например движения, боя или интерфейса. Используйте feature, когда эти части нужно регистрировать вместе при запуске мира. Это модуль логики, а не сцена и не рендерер. При bootstrap сначала проходят все этапы регистрации, затем инициализируются системы.

```ts
// doc-check: features
import { all, component, createWorld, FeatureBase } from '@forge-ecs/core';
import type { World } from '@forge-ecs/core';

const Position = component(() => {
    return { x: 0 };
});

class MovementFeature extends FeatureBase {
    override registerTypes(world: World): void {
        world.types.component(Position);
    }

    override registerSystems(world: World): void {
        world.systems.addUpdate((dt, current) => {
            current.query(all(Position))
                .forEachStableComponents((p) => {
                    p.x += dt;
                });
        });
    }
}

const ecs = createWorld()
    .addFeature(new MovementFeature());

ecs.initialize();

const e = ecs.newEntity()
    .ensure(Position);

ecs.update(1);

if (e.read(Position).x !== 1) {
    throw Error('Feature');
}

ecs.dispose();
```

`ecs.addFeature(feature)` и `ecs.features.add(feature)` регистрируют feature. FeatureBase предоставляет четыре переопределяемых метода:

1. registerTypes — компоненты/tags/Multi/relations.
2. registerState — узлы CoreState.
3. registerServices — ресурсы и адаптеры.
4. registerSystems — стадии и receivers.

Bootstrap проходит **все features по каждому этапу**: сначала types всех, затем state всех, services всех, systems всех, после этого init систем. Сервис может получить state другой feature независимо от порядка их registerServices, если state зарегистрирован на своём этапе. Сложные зависимости сервисов на сервисы всё равно требуют явного порядка/разделения ответственности.

id по умолчанию — constructor класса. Два экземпляра одного класса считаются дубликатом. Для намеренного повторения задайте `override readonly id: object = {};` и обеспечьте независимость регистрируемых данных. Динамические feature toggles/удаление feature после initialize не реализованы.

Сами lifecycle hooks освобождения принадлежат системам, state и ресурсам; FeatureBase не имеет собственного destroy. Ошибка bootstrap приводит к dispose мира с попытками cleanup.

## Passes bootstrap и контракты расширения

Каждый метод `FeatureBase` получает тот же `World`. Реестр сначала вызывает `registerTypes` у всех features, затем `registerState` у всех, потом `registerServices` у всех и в конце `registerSystems` у всех. После этого вызывается `SystemRegistry.initialize()`, где проходят system init. Это четыре отдельных passes, а не четыре callback одного feature подряд.

Из этого порядка следуют практические границы.

- `registerTypes` объявляет component, tag, Multi и relation descriptors. Он должен завершить схему до `world.initialize()` и не создавать entities.
- `registerState` регистрирует state descriptors и их instances в CoreState. Любой service pass уже увидит зарегистрированные state всех features.
- `registerServices` строит service adapters и кладёт их через `world.setResource`. Все services предыдущих feature могут быть зарегистрированы в этом pass, но порядок всё ещё определяется порядком features. Не стройте скрытую циклическую зависимость между сервисами.
- `registerSystems` только добавляет системы в registry. К моменту их `init` все service passes уже завершились.

Регистрируйте общие контракты в общей или владеющей ими feature, а потребителей связывайте через descriptor event или типизированный service. Например, feature движения может отправить `DamageRequested`, а feature здоровья подписаться и обновить свой state. Тогда отправитель знает только payload события, а не конкретный класс здоровья. Если consumer-у требуется синхронный результат, используйте service с явным методом.

Feature работает внутри одного мира и не является контейнером с независимым lifecycle. `FeatureRegistry.add` допускает только один feature с данным `id`, по умолчанию это constructor класса. Повторный экземпляр того же класса требует намеренно переопределённого объектного id и самостоятельных descriptors/services, иначе возникнут конфликты runtime tokens или ресурсов. После начала initialize динамическое добавление запрещено.

Если pass или system init завершился ошибкой, `World.initialize()` запускает `World.dispose()` и повторно выдаёт исходную ошибку. Очистка проходит по lifecycle систем, state и owned resources. Не рассчитывайте, что незавершённый `registerServices` сам будет компенсирован методом feature: у `FeatureBase` нет hook-а `destroy`. Для ресурсов с побочными эффектами используйте descriptor `onDelete` и world ownership либо делайте регистрацию операции локально безопасной.

## Сервис, событие и state через две features

```ts
// doc-check: arch-feature-service-event-state
import {
    createWorld,
    event,
    FeatureBase,
    resource,
    state,
    StateBase,
} from '@forge-ecs/core';
import type { World } from '@forge-ecs/core';

const addPoints = event<{ amount: number }>();
const pointsService = resource<{
    request(amount: number): void;
}>();

class PointsState extends StateBase<1, { total: number }> {
    constructor() {
        super({ total: 0 }, 1);
    }

    add(amount: number): void {
        this.setField('total', this.read().total + amount, 1);
    }
}

const pointsState = state(PointsState, { stableId: 'game.points' });

class PointsFeature extends FeatureBase {
    override registerState(world: World): void {
        world.state.register(pointsState);
    }

    override registerSystems(world: World): void {
        world.systems.addEventReceiver(addPoints, (payload, current) => {
            current.state.get(pointsState)
                .add(payload.amount);
        });
    }
}

class PointsServiceFeature extends FeatureBase {
    override registerServices(world: World): void {
        world.setResource(pointsService, {
            request(amount) {
                world.sendEvent(addPoints, { amount });
            },
        });
    }
}

const ecs = createWorld()
    .addFeature(new PointsServiceFeature())
    .addFeature(new PointsFeature());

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
    throw Error('Feature passes must make state available to services');
}

display.dispose();
ecs.dispose();
```

Порядок добавления здесь намеренно размещает service feature раньше state feature. Все state registrations проходят до service pass, поэтому service может отправить request после bootstrap. Команда проходит через event, state изменяется в receiver-системе, а world update barrier публикует его changed event для display receiver. Feature-ы не обращаются к классам друг друга.

---

[← Системы и порядок выполнения](14-systems.md) · [Оглавление](index.md) · [Состояние →](16-state.md)
