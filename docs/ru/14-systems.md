# Системы и порядок выполнения

[Полное руководство](index.md) · API **0.5.0**

Системы применяют правила приложения к данным сущностей. Используйте их, чтобы отделить поведение от хранения и задать порядок, обработку событий, подготовку и очистку. Стадии `update`, `fixed`, `late` и `render` вызывает host-код, когда это нужно. Мир не запускает игровой цикл автоматически. `init` и `destroy` — lifecycle-callback, а не стадии кадров.

```ts
// doc-check: system-factories
import {
    all,
    component,
    createWorld,
    createSystem,
    createCallOnceSystem,
    createEventSystem,
    event,
} from '@forge-ecs/core';

const Position = component(() => {
    return { x: 0 };
});
const damage = event<{ amount: number }>();
const ecs = createWorld();

ecs.types.component(Position);

let disposed = false;
let received = 0;
const movement = createSystem({
    createContext(current) {
        return {
            query: current.query(all(Position)),
        };
    },
    init(context, current) {
        void context;
        void current;
    },
    update(context, dt, current) {
        context.query
            .forEachStableComponents((position) => {
                position.x += dt;
            });
        void current;
    },
    destroy(context, current) {
        disposed = true;
        void context;
        void current;
    },
});
const once = createCallOnceSystem((current) => {
    current.newEntity()
        .ensure(Position);
});
const onDamage = createEventSystem(damage, {
    handle(payload, current) {
        received += payload.amount;
        void current;
    },
});

ecs.systems.addUpdate(movement, 100);
ecs.systems.addCallOnce(once);
ecs.systems.addEventReceiver(damage, onDamage, 200);
ecs.initialize();
ecs.sendEvent(damage, { amount: 5 });
ecs.update(0.5);

if (
    ecs.query(all(Position))
        .one()
        ?.read(Position).x !== 0.5 ||
    received !== 5
) {
    throw Error('Systems');
}

ecs.dispose();

if (!disposed) {
    throw Error('Destroy');
}
```

`createSystem` принимает stateless callback `(dt, ecs) => void`, простой lifecycle-объект или описание с контекстом через `createContext(ecs)`, `init(context, ecs)`, `update(context, dt, ecs)` и `destroy(context, ecs)`. Тип полей контекста выводится из результата фабрики. Контекст создаётся один раз для каждой регистрации во время initialize после всех проходов features. Повторное использование descriptor в другом мире создаёт независимый контекст. `createCallOnceSystem` принимает одноразовую работу. `createEventSystem(damage, handler)` выводит payload из event descriptor и не подписывается, пока его не добавили через `addEventReceiver`.

В описании с контекстом `update` обязателен, а `init` и `destroy` необязательны. Неизвестные имена hooks, отсутствие обязательного hook-а и несовместимые аргументы отклоняются при объявлении descriptor. Изменяемые кеши храните в возвращаемом контексте, а не в общем descriptor. `createSystem` возвращает непрозрачный descriptor, для каждой регистрации registry создаёт собственный runner.

Обычные функции и объекты также принимаются напрямую. Альтернатива фабрике — объект `satisfies System`: он контекстно типизирует параметры и проверяет контракт.

Число order должно быть конечным; при равенстве сохраняется порядок регистрации. Все регистрации систем выполняются до initialize.

| Регистрация                              | Вызов host               | Автоматический state dispatch |
| ---------------------------------------- | ------------------------ | ----------------------------- |
| addUpdate(system, order?)                | ecs.update(dt)           | После успешной стадии         |
| addFixed(system, order?)                 | ecs.fixed(dt)            | Нет                           |
| addLate(system, order?)                  | ecs.late(dt)             | После успешной стадии         |
| addRender(system, order?)                | ecs.render(dt)           | Нет                           |
| addCallOnce(system, order?)              | init при initialize      | Нет отдельной кадровой стадии |
| addRateLimitedUpdate(hz, system, order?) | Внутри update            | Общий barrier update          |
| addEventReceiver(def, handler, order?)   | Чтение receiver в update | Общий barrier update          |

`dt` — конечное неотрицательное число, единицу времени выбирает host; обычно секунды. ECS не выполняет автоматический fixed-step и не знает глобального Time. Прямой вызов `ecs.systems.update(dt)` не вызывает state barrier; обычно используйте World-фасад.

Системы инициализируются в общем порядке order/registration; освобождаются в обратном порядке. При неуспешном init закрываются уже начавшие инициализацию системы, включая упавшую. Повторный запуск той же стадии из её callback отклоняется; исключение снимает running guard. Ошибка update прерывает оставшуюся стадию и автоматический dispatch после неё не выполняется.

## Одноразовая работа

```ts
ecs.systems.addCallOnce((world) => {
    /* Создать начальную сцену. */
});
ecs.systems.addCallOnce({
    init: (world) => {
        /* Создать ресурс. */
    },
    destroy: (world) => {
        /* Освободить собственное владение. */
    },
});
```

## Ограничение частоты

`addRateLimitedUpdate(10, system)` копит dt до 0.1 секунды и передаёт всё накопленное время **одним** вызовом, после чего сбрасывает accumulator. Большой dt не вызывает несколько catch-up шагов. dt=0 не вызывает inner system; hz≤0 означает каждый положительный dt. hz должен быть конечным.

## Системный receiver

```ts
ecs.systems.addEventReceiver(
    damage,
    (payload, world) => {
        // payload имеет тип события, без .value.
    },
    200,
);
```

Либо передайте `{ handle, init?, destroy? }`. Receiver создаётся перед inner init, закрывается даже при ошибке init/destroy. Порядок систем определяет, увидит ли обработчик отправленные ранее в этом update события.

changedEvent от state, отправленный автоматическим barrier **в конце** update, станет доступен receiver-системе при следующем её запуске. Для UI в этом же кадре можно читать отдельный receiver после ecs.update или использовать late с учётом порядка.

## Порядок выполнения и границы стадий

`addUpdate`, `addFixed`, `addLate`, `addRender`, `addCallOnce`, `addRateLimitedUpdate` и `addEventReceiver` возвращают тот же `SystemRegistry` для fluent-регистрации. Все записи нужно добавить до `ecs.initialize()`. Реестр сортирует их по конечному `order`, а равные значения — по порядку добавления. Внутри одной стадии порядок вызовов стабилен.

`ecs.update(dt)` запускает update-системы и затем один `state.dispatch()`, если проход завершился нормально. `ecs.late(dt)` имеет такой же barrier после late-систем. `fixed` и `render` выполняют только свою группу. Прямой вызов `ecs.systems.update(dt)` пропускает world barrier, поэтому host-код обычно должен вызывать фасад мира. ECS не задаёт частоту fixed/render, clock или catch-up policy.

Контекст каждой системы создаётся во время bootstrap после регистрации types, state, services и systems всех features. Затем вызывается `init(context, ecs)`. При Dispose `destroy(context, ecs)` вызывается в обратном порядке для каждой системы с созданным контекстом, даже если её hook `init` завершился ошибкой. Ошибки destroy собираются в `AggregateError`. Ошибка update прекращает текущую группу, снимает guard стадии и не запускает её следующий state barrier.

Стадия не допускает повторного запуска самой себя из своего callback. Другие операции, для которых мир требует safe point, также нельзя выполнять из callbacks. Передавайте между стадиями намерение через event или state, а не вызывайте `ecs.load`, `ecs.reset` или `ecs.dispose` из системы.

`addRateLimitedUpdate(hz, system)` сохраняет accumulator в обвязке этой регистрации. Достижение интервала передаёт накопленный `dt` одним вызовом и обнуляет accumulator, поэтому большой шаг не размножается на несколько вызовов. Частота `hz` должна быть конечной. При `hz <= 0` inner system вызывается на каждом положительном `dt`.

`addEventReceiver(def, handler, order)` регистрирует receiver в init и закрывает его в destroy, включая путь с ошибкой. Событие, отправленное одной системой, может быть обработано receiver-системой позже в той же update-группе, если receiver стоит после отправителя и событие уже было в момент начала его `forEach`. Запись, отправленная изнутри самого receiver callback, останется за верхней границей текущего прохода.

## Выбор формы системы

Функция удобна для stateless update. Используйте описание с контекстом, если системе нужен кешированный query или изменяемые runtime-данные с cleanup. Descriptor можно повторно использовать в разных мирах, поскольку каждая регистрация получает независимый контекст. Все формы системы нужно добавить в группу стадии или receiver до `ecs.initialize()`.

У event-системы `handle` получает payload напрямую, без `EventRecord`; lifecycle `init` может настроить обработчик, а `destroy` должен освобождать принадлежащие ему ресурсы. Фабрика `createEventSystem(def, system)` использует descriptor для compile-time типа payload, но подписка появится только после `addEventReceiver`. Не заменяйте устойчивый event descriptor новым descriptor-ом с тем же payload type, так как runtime channels индексируются token-ом descriptor.

Минимизируйте работу в callback и не рассчитывайте на повтор доставки записи после исключения. Receiver продвигает cursor перед вызовом handler, а значит повторный вызов стадии не воспроизведёт уже начатый event. Для повторяемой обработки кладите работу в durable state/resource либо моделируйте retry явно.

---

[← События](13-events.md) · [Оглавление](index.md) · [Модули логики и запуск мира →](15-features.md)
