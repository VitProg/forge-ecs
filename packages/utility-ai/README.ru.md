# @forge-ecs/utility-ai

[История изменений](CHANGELOG.ru.md)

Типизированный выбор действий на основе Utility AI для ForgeECS. Пакет независимо оценивает действия в одном или нескольких каналах, применяет решения и вызывает lifecycle-хуки `enter`, `update` и `exit`.

Каналы позволяют агенту одновременно решать разные задачи. Например, он выбирает патруль или преследование в канале движения, а в боевом канале — стрельбу или удержание огня. Действия задаются типизированными объектами. Это планировщик действий, не behavior tree, GOAP-планировщик или визуальный редактор графов.

## Установка

```sh
pnpm add @forge-ecs/core @forge-ecs/utility-ai
```

## Пример

```ts
import { component, createWorld } from '@forge-ecs/core';
import {
    createUtilityAI,
    defineUtilityAction,
    defineUtilityChannel,
    defineUtilityDomain,
} from '@forge-ecs/utility-ai';

const Sensor = component(() => {
    return { visible: false };
});
const Weapon = component(() => {
    return { ready: false };
});

const Patrol = defineUtilityAction({
    name: 'Patrol',
    createState() {
        return { elapsed: 0 };
    },
    score({ entity }) {
        return entity.read(Sensor).visible ? 0.1 : 1;
    },
    update({ dtSeconds }, state) {
        state.elapsed += dtSeconds;
    },
});
const Pursue = defineUtilityAction({
    name: 'Pursue',
    score({ entity }) {
        return entity.read(Sensor).visible ? 2 : 0;
    },
    minActiveSeconds: 0.25,
    cooldownSeconds: 0.5,
});
const Fire = defineUtilityAction({
    name: 'Fire',
    score({ entity }) {
        return entity.read(Weapon).ready ? 2 : 0;
    },
});
const HoldFire = defineUtilityAction({
    name: 'HoldFire',
    score({ entity }) {
        return entity.read(Weapon).ready ? 0 : 1;
    },
});
const Movement = defineUtilityChannel({
    name: 'Movement',
    actions: [Patrol, Pursue],
    thinkIntervalSeconds: 0.1,
    switchThreshold: 0.15,
});
const Combat = defineUtilityChannel({
    name: 'Combat',
    actions: [Fire, HoldFire],
    thinkIntervalSeconds: 0.05,
});
const DroneAI = defineUtilityDomain({
    name: 'Drone',
    channels: [Movement, Combat],
});

const ecs = createWorld();

ecs.types
    .component(Sensor)
    .component(Weapon);
const ai = createUtilityAI(ecs, DroneAI);

ecs.initialize();

const drone = ecs
    .newEntity()
    .set(Sensor, { visible: true })
    .set(Weapon, { ready: true });
const scout = ecs
    .newEntity()
    .set(Sensor, { visible: false })
    .set(Weapon, { ready: false });

ai.add(drone);
ai.add(scout);
ecs.update(1 / 60);
ai.request(scout, Movement);
ecs.update(1 / 60);

console.log(ai.getSnapshot(drone)?.channels);
console.log(ai.getSnapshot(scout)?.channels);

ai.remove(drone);
ai.remove(scout);
ai.dispose();
ecs.dispose();
```

Компоненты `Sensor` и `Weapon` регистрируются до инициализации, а после `ecs.initialize()` каждый агент получает собственные значения. Оценка читает игровые факты через `context.entity`. `createState` хранит изменяемое runtime-состояние действия отдельно для каждого агента. Общие ресурсы и state мира подходят для действительно общих данных и сервисов, но не для сенсоров или оружия отдельных агентов.

Создайте controller до `ecs.initialize()`. Он регистрирует внутренний компонент и одну упорядоченную систему обновления. Utility AI продвигается через `ecs.update(dtSeconds)` один раз за кадр. Отдельного метода tick у controller нет.

## Решения и cadence

Каналы выбирают независимо. Итоговый score равен `rawScore * baseBias + additiveBias`, значения по умолчанию — `1` и `0`. При равном score побеждает первое зарегистрированное действие. `thinkIntervalSeconds` задаёт период оценки и по умолчанию равен нулю, то есть оценка проходит при каждом обновлении мира. `switchThreshold` удерживает текущее действие, пока другая оценка не превысит его score больше заданного порога. `minActiveSeconds` ограничивает минимальное время активности. `cooldownSeconds` каждого действия учитывается отдельно после выхода.

`ai.request(entity, channel?)` просит оценить действия раньше срока. Если канал не указан, запрос получают все каналы. Запрос из action callback откладывается до следующего тика, обходит cadence и не запускает повторную оценку рекурсивно в текущем тике.

Каждое обновление мира состоит из трёх фаз: оценка всех подходящих каналов, применение всех переходов, обновление всех активных действий. Поэтому score не зависит от порядка action updates.

## Состояние и очистка

`createState` создаёт изменяемое состояние для активации действия у конкретного агента. TypeScript выводит его тип для `enter`, `update` и `exit`. Для непустого пользовательского состояния фабрика обязательна. Состояние изолировано по агенту и каналу. `UtilityContext` содержит `entity`, `world`, `dtSeconds` и симуляционное `nowSeconds`.

`pause` и `resume` приостанавливают или возобновляют оценки и обновления действия в одном или всех каналах. `remove` вызывает выход активных действий и удаляет регистрацию агента. `dispose` очищает оставшихся живых агентов и безопасен при повторном вызове. `getSnapshot` возвращает замороженный read-only снимок решений, score, pause-состояния и времени.

Stale-регистрация удаляется при следующем обновлении runtime. Для уже уничтоженного entity `exit` не вызывается, так как его компоненты больше нельзя безопасно читать. Снимок stale или незарегистрированного entity равен `undefined`. Вызовы `add`, `remove`, `pause`, `resume` и `dispose` из action callback запрещены. `request` разрешён и отложен. Callback-функции и изменяемое состояние являются runtime-данными и не сериализуются.

## Запускаемый пример enemy-drone

Запускаемый пример [enemy-drone.ts](examples/enemy-drone.ts) использует компоненты `Position`, `Sensor` и `Energy`. Канал `Movement` выбирает между `Patrol` и `ApproachThreat`, канал `Combat` — между `HoldFire` и `FirePulse`. Действия движения хранят таймер `elapsed` в состоянии, созданном через `createState`.

Запуск из корня репозитория:

```sh
corepack pnpm --filter @forge-ecs/utility-ai example
```

При первом обновлении выбираются `Patrol` и `HoldFire`. Затем пример делает цель видимой на расстоянии `3`, запрашивает оценку обоих каналов и проверяет выбор `ApproachThreat` и `FirePulse`. Программа печатает решения, удаляет агента и освобождает мир. Это headless-пример поведения без рендеринга или UI.

## Разработка

```sh
pnpm --filter @forge-ecs/utility-ai build
pnpm --filter @forge-ecs/utility-ai typecheck
pnpm --filter @forge-ecs/utility-ai test
```

Смотрите [исходники](https://github.com/VitProg/forge-ecs/tree/main/packages/utility-ai/src), [руководство на английском](https://forge-ecs.vikbite.eu/utility-ai), [на русском](https://forge-ecs.vikbite.eu/ru/utility-ai) и [на испанском](https://forge-ecs.vikbite.eu/es/utility-ai).
