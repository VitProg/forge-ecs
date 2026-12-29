# Рецепты

[Полное руководство](index.md) · API **0.4.0**

Рецепты показывают, как сочетать API ForgeECS в задачах приложения. Используйте их как отправную точку для разделения обнаружения и структурных изменений, подключения цикла host-кода или интеграции state с events. Host-приложение сохраняет контроль над запуском стадий мира.

## Detect → event → Apply

Ниже полностью работающий вариант: stable-детектор отправляет команды, следующая система меняет структуру.

```ts
// doc-check: detect-apply
import { all, component, createWorld, event } from '@forge-ecs/core';
import type { EntityGID } from '@forge-ecs/core';

const Health = component(() => {
    return { value: 0 };
});
const destroyRequested = event<{ target: EntityGID }>();
const ecs = createWorld();

ecs.types.component(Health);
ecs.systems.addUpdate((_dt, world) => {
    world.query(all(Health))
        .forEachStable((entity) => {
            if (entity.read(Health).value <= 0) {
                world.sendEvent(destroyRequested, { target: entity.gid });
            }
        });
}, 100);
ecs.systems.addEventReceiver(
    destroyRequested,
    (command, world) => {
        const target = world.resolve(command.target);

        target?.destroy();
    },
    200,
);
ecs.initialize();
ecs.newEntity()
    .set(Health, { value: 0 });
ecs.update(1 / 60);

if (ecs.entityCount !== 0) {
    throw Error('Detect/apply');
}

ecs.dispose();
```

Если команду могут отправить несколько детекторов, повторный destroy должен быть допустим доменной логикой; resolve устаревшего gid вернёт undefined. Не передавайте голый numeric id, который может быть переработан до Apply.

## Host-цикл браузера

```ts
let previous = performance.now();

function frame(now: number): void {
    const dt = Math.min((now - previous) / 1000, 0.1);

    previous = now;
    ecs.update(dt);
    ecs.late(dt);
    ecs.render(dt);
    requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
```

Ограничение dt здесь — политика примера, не функция ECS. fixed-step accumulator, паузу, обработку потери фокуса и отрисовку host реализует отдельно. При закрытии приложения прекратите loop, затем dispose мира.

## Подключение Pixi/физики

Храните renderer/physics world в resource, handles — в компонентах с onDelete. Detect/Apply обновляет логические данные, render-система синхронизирует представление. Передавайте между features events/state, а не скрытые обращения к глобальному миру. Готовых Pixi/Box2D/Clipper адаптеров в пакете пока нет.

---

[← Хранилища и память](20-storage-and-performance.md) · [Оглавление](index.md) · [Архитектура и ограничения →](22-limits.md)
