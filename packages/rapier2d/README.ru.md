# @forge-ecs/rapier2d

`@forge-ecs/rapier2d` — необязательная fixed-step physics feature для ForgeECS на закреплённом WASM-пакете `@dimforge/rapier2d-compat` 0.21.0. ForgeECS владеет ECS-данными и циклом приложения, Rapier — движением rigid body. В этом пакете нет зависимости от PixiJS или игровой логики.

## Установка и инициализация

```sh
npm install @forge-ecs/rapier2d@0.1.0 @forge-ecs/core@^0.5.4 @forge-ecs/movement@0.1.0
# Только для необязательного manifold-to-Contacts adapter:
npm install @forge-ecs/contacts@0.1.0
```

Перед инициализацией Core world асинхронно инициализируйте встроенный WASM. Каждый вызов создаёт feature definition. Каждый world, который её регистрирует, владеет одним ресурсом Rapier `World`.

```ts
import { createWorld } from '@forge-ecs/core';
import { createRapier2dFeature } from '@forge-ecs/rapier2d';

const world = createWorld();
world.addFeature(await createRapier2dFeature({ gravity: { x: 0, y: -9.81 }, order: 20 }));
world.initialize();
// Создавайте сущности, затем вызывайте world.fixed(dtSeconds).
world.dispose(); // освобождает принадлежащий world объект Rapier World
```

`gravity` по умолчанию равна `(0, -9.81)`, `order` — `0`. Feature отклоняет не конечные gravity/order и неположительный или не конечный fixed-step интервал.

## Компоненты и формы коллайдеров

Публичный entry экспортирует `PhysicsBody`, `PhysicsCollider`, `AngularVelocity`, `createPhysicsBodyConfig`, `DEFAULT_PHYSICS_BODY_CONFIG`, `createRapier2dFeature`, `getRapierBody`, `getRapierColliders`, `getRapierColliderOwner`, `castRapierCircle` и `overlapRapierCircle` с типами их query options/result.

Сущности с `PhysicsBody` нужны `Position`, `Rotation` и `Velocity` из `@forge-ecs/movement`. Если присутствуют `PreviousPosition` и `PreviousRotation`, feature обновляет их перед шагом. `AngularVelocity` необязателен и хранит радианы в секунду. Поддерживаются режимы `dynamic`, `fixed`, `kinematicPosition` и `kinematicVelocity`. `createPhysicsBodyConfig()` по умолчанию создаёт dynamic body с gravity scale `1`, нулевым линейным и угловым damping, включённым sleep и выключенным CCD. Overrides: `type`, `gravityScale`, `linearDamping`, `angularDamping`, `canSleep` и `ccdEnabled`.

У сущности одно rigid body и ноль или больше записей `PhysicsCollider` multi. Поддерживаются локальные формы `ball`, `cuboid` и `convexHull`. Каждая запись может задавать локальные translation/rotation, density, friction, restitution, sensor и enabled. Коллайдер по умолчанию — ball радиуса `0.5` в начале координат, rotation `0`, density `1`, friction `0.5`, restitution `0`, sensor выключен, enabled включён. Для convex hull нужны хотя бы три конечные локальные точки. Несколько convex pieces прикрепляются к одному body. Это позволяет геометрическому адаптеру описывать compound shape, не перенося polygon operations в этот пакет.

Dynamic body после шага записывает pose и velocity в movement components. Fixed и position-kinematic читают pose из ECS. Velocity-kinematic читает velocity из ECS. `order` определяет порядок physics fixed system относительно других систем Core.

## Lifecycle и handles

Feature создаёт body/collider handles при появлении component data, обновляет colliders при изменении их описаний и удаляет handles при исчезновении body component или ECS entity. Core snapshots сохраняют сериализуемые ECS-настройки. Rapier handles — derived runtime state, поэтому после Core load они перестраиваются на следующем fixed step. Disposal Core world очищает runtime maps и один раз освобождает его Rapier `World`.

`getRapierBody(world, gid)` возвращает live body или `undefined`. `getRapierColliders(world, gid)` возвращает handles коллайдеров этой сущности. `getRapierColliderOwner(world, handle)` находит ECS GID по действующему collider handle. Handles принадлежат конкретному world и становятся недействительными после удаления сущности, load/rebuild или disposal. Не храните их дольше этих границ lifecycle.

`castRapierCircle(world, options)` выполняет query первого попадания по последнему состоянию Rapier query pipeline. `origin` и `rotation` задают начальную world-позу круга, `delta` — перемещение за один нормализованный tick, `radius` должен быть положительным, `maxToi` должен быть в `(0, 1]`. Необязательный `acceptGid` фильтрует целые ECS-владельцы коллайдеров, в том числе сущности с несколькими collider records. Результат содержит точный owner GID, handle коллайдера, нормализованный TOI, world-space witness point цели и world-space outward normal от цели к движущемуся кругу. Выполняйте query после того fixed step Rapier, чьи collider позиции нужно проверять. Если движущийся круг передан как endpoint A в ContactTracker, инвертируйте normal для его соглашения A-к-B.

`overlapRapierCircle(world, options)` выполняет stationary intersection query и возвращает уникальные замороженные owner GID. Точка, normal и TOI отсутствуют. Используйте функцию для overlap gating или selection. Contacts tracker требует реальную contact geometry, поэтому результаты этого query нельзя передать как `ContactsTransition` observations.

## Адаптер lifecycle контактов

Необязательный subpath `@forge-ecs/rapier2d/contacts` соединяет Rapier manifolds с backend-neutral tracker `@forge-ecs/contacts/ecs`. Сначала добавьте Rapier feature, затем зарегистрируйте Contacts feature с большим порядком fixed system:

```ts
import { createRapier2dFeature } from '@forge-ecs/rapier2d';
import { createRapierContactsFeature } from '@forge-ecs/rapier2d/contacts';
import { ContactsTransition } from '@forge-ecs/contacts/ecs';

world.addFeature(await createRapier2dFeature({ order: 10 }));
world.addFeature(createRapierContactsFeature({ order: 11 }));
world.systems.addEventReceiver(ContactsTransition, (transition) => {
    console.log(transition.type, transition.a, transition.b);
});
```

Адаптер читает solid Rapier contact manifolds после fixed step, объединяет contacts нескольких compound colliders в одну unordered ECS body pair и передаёт реальные world-space point и normal manifolds. TOI отсутствует, поскольку Rapier pair manifolds не сообщают время sweep-попадания. Sensor intersections не считаются контактами этого адаптера, так как у них нет contact manifold normal. Удалённый endpoint даёт явный exit с причиной `destroyed`, удалённый body/collider state — `removed`. При separation tracker выдаёт обычный exit. Core reset/load меняет entity epoch и бесшумно очищает прежнее поколение tracker, без синтетического reset exit.

Если gameplay также собирает synthetic sweeps, создайте один `createRapierContactsCollector()` и объединяйте его complete `contacts` и `exclusions` в том же Contacts provider. Не регистрируйте второй Contacts feature в одном World. Collector отслеживает только пары, которые ранее увидел от Rapier, поэтому не пометит посторонние synthetic pairs как removed.

## Headless example и проверки

В checkout ForgeECS выполните `pnpm --filter @forge-ecs/rapier2d example`. Упакованный `dist/examples/headless-lifecycle.js` создаёт body с двумя convex colliders, выполняет fixed steps, проверяет синхронизацию pose, удаляет entity и освобождает world. Скрипт `test` собирает TypeScript и запускает lifecycle tests. `prepack` собирает package output.

## Область и лицензии

Root feature отвечает за lifecycle body/collider и синхронизацию transforms. Необязательный subpath `@forge-ecs/rapier2d/contacts` собирает реальные Rapier manifold transitions через `@forge-ecs/contacts`. Пакет не разбивает полигоны, не строит meshes, не применяет damage и не выбирает gameplay policy. Исходный код пакета распространяется по MIT. Закреплённая Rapier dependency лицензирована Apache-2.0. Атрибуция и полный текст лицензии включены в [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) и `LICENSES/Apache-2.0.txt`.
