# @forge-ecs/contacts

Backend-neutral библиотека для жизненного цикла 2D-контактов и геометрии кругов. Корневой entry point не зависит от ECS, Pixi или физического движка.

## Entry points

- `@forge-ecs/contacts` — `ContactTracker` и чистые circle/AABB проверки.
- `@forge-ecs/contacts/geometry-2d` — прямой entry point геометрии.
- `@forge-ecs/contacts/spatial` — conservative swept-circle кандидаты поверх `@forge-ecs/spatial`.
- `@forge-ecs/contacts/ecs` — необязательная fixed-phase feature для ForgeECS.

Для ECS entry нужен `@forge-ecs/core`, для spatial entry нужен `@forge-ecs/spatial`. Contacts не импортирует Pixi. Browser example использует отдельный адаптер `@forge-ecs/pixi`.

## Установка

```sh
npm install @forge-ecs/contacts@0.1.0
# Только для необязательных ECS или spatial adapters:
npm install @forge-ecs/core@^0.5.4 @forge-ecs/spatial@^0.2.0
```

## Tracker пар

```ts
import { ContactTracker } from '@forge-ecs/contacts';

const tracker = new ContactTracker({ mode: 'undirected' });
const world = Symbol('simulation');
const a = { world, epoch: 0, id: 2, generation: 0 };
const b = { world, epoch: 0, id: 5, generation: 1 };
tracker.beginFrame(1 / 60);
tracker.submit(a, b, {
    normal: { x: 1, y: 0 },
    point: { x: 4, y: 0 },
    penetration: 0,
});

const result = tracker.endFrame();
if (result.committed) {
    for (const transition of result.events) console.log(transition.type);
}
```

Каждый полный кадр выдаёт по одному `enter`, `stay` или `exit` на пару. В undirected режиме A/B и B/A дедуплицируются. Нормаль направлена от канонического A к B, при обратном порядке submission tracker её инвертирует. В `directed` режиме порядок входит в ключ.

При неполном сборе вызовите `abortFrame()`. Последние активные пары сохраняются, ложный `exit` не появляется. При переполнении лимита событий `endFrame()` возвращает `committed: false` и не применяет ни один переход. `snapshot(limit)` возвращает не более `limit` неизменяемых копий. `clear()` удаляет derived state без событий выхода.

`ContactGid` содержит точные `world` symbol, `epoch`, `id` и `generation`. Это DTO идентичности, а не ссылка на живую ECS-сущность.

## Геометрия

`circlesOverlap`, `circleAabbOverlap` и `aabbsOverlap` учитывают точное касание. `sweepCircleCircle(moving, movingDelta, target, targetDelta)` рассчитывает относительное движение и возвращает `toi` в `[0, 1]`, точку контакта и outward-нормаль от target к moving. `ContactGeometry.normal` направлена A-к-B, поэтому нормаль sweep нужно инвертировать, если moving передан как A.

## Spatial broadphase

`collectSweptCircleCandidates(world, spatial, bodies, options)` повторно использует существующий point-center `SpatialIndex`. Перед вызовом индекс должен содержать стартовый центр каждой переданной формы. Body включает радиус круга и линейное перемещение. `maxTargetRadius` и `maxTargetDisplacement` должны ограничивать всех участников. Запрос покрывает обе траектории и возвращает уникальные недиректные кандидаты. Для точного narrowphase применяйте `sweepCircleCircle`. Ошибка лимита spatial-запроса или кандидатов выбрасывается до возврата частичного списка.

## ECS feature

Provider читает текущее ECS состояние и возвращает полный narrowphase frame. Запускаемый [`examples/ecs-synthetic.ts`](examples/ecs-synthetic.ts) регистрирует circle components, выбирает их точные GID, вычисляет overlap geometry и возвращает `{ complete: true, contacts }`. Основная сборка feature выглядит так:

```ts
world.types.component(Position).component(CircleRadius);
world.addFeature(createContactsFeature({ order: 20, collect: collectCircleContacts }));
world.systems.addEventReceiver(ContactsTransition, (transition) => {
    console.log(transition.type, transition.a.id, transition.b.id);
});
```

Полный callback, circle narrowphase и вызовы fixed-step приведены в запускаемом примере. Для ECS adapter установите `@forge-ecs/core`.

Provider возвращает полный кадр с точными GID, геометрией, optional нормализованным `toi` и явными exclusions. Для дубликатов последняя observation задаёт и geometry, и TOI. TOI не выводится из enter/stay, на exit его нет. Неполный кадр ничего не публикует и не закрывает старые пары. Ошибки по умолчанию пробрасываются. `onError` может вернуть `'abort'`, чтобы сохранить прежний кадр и bounded diagnostics.

Зарегистрируйте receivers до первого события. Receiver Core получает независимый cursor. Resource-owned tracker очищается при смене `entityEpoch` на reset/load и при disposal feature. Exclusion удалённого endpoint сохраняет GID и не разыменовывает удалённую сущность.

Feature только отслеживает переходы контакта. Она не перемещает сущности, не решает столкновения и не содержит damage/gameplay правил.

## Примеры

- `pnpm --filter @forge-ecs/contacts example` запускает headless tracker и sweep.
- `pnpm --filter @forge-ecs/contacts example:browser` открывает небольшой Pixi 2D contact scene.
