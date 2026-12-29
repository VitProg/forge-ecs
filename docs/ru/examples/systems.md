# Lifecycle, стадии и расписание

[← К оглавлению примеров](../examples.md)

## Назначение

Использует фабрики систем и их менеджер для демонстрации инициализации, host-управляемых стадий, порядка и ограниченных по частоте обновлений.

## Как работает пример

1. Зарегистрировать callback-и update, fixed, late и render и записывать их порядок.
2. Создать систему с lifecycle-hooks и работой с ограниченной частотой.
3. Запустить стадии host-кода с выбранными интервалами и проверить порядок, количество и конечное состояние компонента.

## Ожидаемый результат

Проверки записывают порядок callback-вызовов и число обновлений, делая scheduling видимым без host-движка.

## Запуск примера

`pnpm dlx @forge-ecs/examples systems`

## Исходник

[https://github.com/VitProg/forge-ecs/blob/main/examples/systems.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/systems.ts)

::: details Полный код

```typescript
import { all, component, createSystem, createWorld } from '@forge-ecs/core';

const Counter = component(() => {
    return { value: 0 };
});
const ecs = createWorld();

ecs.types.component(Counter);
const order: string[] = [];
const entity = ecs.newEntity()
    .ensure(Counter);
const movement = createSystem({
    createContext(current) {
        return {
            query: current.query(all(Counter)),
        };
    },
    init(context) {
        order.push('init');
        void context;
    },
    update(context, dt) {
        context.query
            .forEachStableComponents((counter) => {
                counter.value += dt;
            });
        order.push('update');
    },
    destroy(context) {
        order.push('destroy');
        void context;
    },
});

ecs.systems.addFixed(() => {
    order.push('fixed');
});
ecs.systems.addLate(() => {
    order.push('late');
});
ecs.systems.addRender(() => {
    order.push('render');
});
ecs.systems.addUpdate(movement);

let elapsed = 0;

ecs.systems.addRateLimitedUpdate(2, (dt) => {
    elapsed += dt;
});
ecs.initialize();
ecs.fixed(0.1);
ecs.late(0.01);
ecs.update(0.25);
ecs.update(0.25);
ecs.render(0.01);
const finalValue = entity.read(Counter).value;

ecs.dispose();

if (
    finalValue !== 0.5 ||
    elapsed !== 0.5 ||
    order.join(',') !== 'init,fixed,late,update,update,render,destroy'
) {
    throw new Error('System stages, rate limiter, or lifecycle order failed');
}

console.log('systems: lifecycle, stages, ordering and rate-limited elapsed time');
```

:::
