# Utility AI

[История изменений](changelog/utility-ai.md)

`@forge-ecs/utility-ai` добавляет типизированный выбор действий на основе Utility AI в ForgeECS World. Он оценивает действия отдельно внутри одного или нескольких каналов, применяет решения и вызывает `enter`, `update` и `exit` для активного действия.

Канал представляет отдельную область поведения. Например, движение выбирает патруль или преследование, а бой — стрельбу или удержание огня. В каждом канале активно одно действие. Это планировщик действий, не behavior tree, GOAP-планировщик или редактор графов.

## Установка

```sh
pnpm add @forge-ecs/core @forge-ecs/utility-ai
```

## Рабочий пример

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

Вызывайте `createUtilityAI` до `ecs.initialize()`. Runtime регистрирует внутренний компонент агента и одну упорядоченную систему обновления. Один вызов `ecs.update(dtSeconds)` продвигает и ECS, и Utility AI. Отдельно вызывать tick controller не нужно.

## Оценка и выбор

`score(context)` возвращает исходную оценку действия. Runtime вычисляет `rawScore * baseBias + additiveBias`. По умолчанию bias равны `1` и `0`. При равных score побеждает действие, зарегистрированное раньше.

Каналы оцениваются независимо. `thinkIntervalSeconds` задаёт период оценки. Значение по умолчанию равно нулю, то есть оценка проходит при каждом обновлении мира. `switchThreshold` удерживает текущее действие, если альтернативный score не превышает его больше чем на этот порог. `minActiveSeconds` ограничивает минимальное время активности. `cooldownSeconds` отслеживается отдельно для каждого действия после выхода.

`ai.request(entity, channel?)` просит выполнить оценку раньше срока. Если канал не указан, запрос получают все каналы. Запрос из action callback откладывается до следующего тика и обходит cadence, не запуская рекурсивную оценку в том же тике.

Обновление мира проходит в три фазы: оценить все подходящие каналы, применить переходы, обновить активные действия. Поэтому действия обновлений не влияют на порядок оценки каналов в этом же кадре.

## Состояние и lifecycle

`createState` создаёт изменяемое состояние на агента при входе действия. TypeScript выводит возвращаемый тип для callback `enter`, `update` и `exit`. Для непустого пользовательского типа фабрика обязательна. Состояние изолировано по агенту и каналу. `UtilityContext` содержит `entity`, `world`, `dtSeconds` и симуляционное `nowSeconds`.

`pause(entity, channel?)` и `resume(entity, channel?)` останавливают или возобновляют оценки и обновления действий. `remove(entity)` вызывает выход активных действий и удаляет агента. `dispose()` завершает действия оставшихся живых агентов, его можно вызывать повторно. `getSnapshot(entity)` возвращает замороженный read-only снимок активных/запрошенных действий, score, pause-состояния и времени.

При внешнем уничтожении entity runtime удаляет stale-регистрацию при следующем обновлении мира. `exit` для уже уничтоженной сущности пропускается, поскольку её компоненты нельзя безопасно читать. Для stale или незарегистрированного entity снимок равен `undefined`.

Вызовы `add`, `remove`, `pause`, `resume` и `dispose` из action callback запрещены, чтобы не выполнять структурные операции рекурсивно. `request` разрешён и отложен. Пакет не сериализует callback-функции или изменяемое состояние действий.

## Запускаемый пример enemy-drone

Запускаемый пример [enemy-drone.ts](https://github.com/VitProg/forge-ecs/blob/main/packages/utility-ai/examples/enemy-drone.ts) использует компоненты `Position`, `Sensor` и `Energy`. Канал `Movement` выбирает между `Patrol` и `ApproachThreat`, канал `Combat` — между `HoldFire` и `FirePulse`. Действия движения хранят таймер `elapsed` в состоянии, созданном через `createState`.

Запуск из корня репозитория:

```sh
corepack pnpm --filter @forge-ecs/utility-ai example
```

При первом обновлении выбираются `Patrol` и `HoldFire`. Затем пример делает цель видимой на расстоянии `3`, запрашивает оценку обоих каналов и проверяет выбор `ApproachThreat` и `FirePulse`. Программа печатает решения, удаляет агента и освобождает мир. Это headless-пример поведения без рендеринга или UI.

## Проверки разработки

```sh
pnpm --filter @forge-ecs/utility-ai build
pnpm --filter @forge-ecs/utility-ai typecheck
pnpm --filter @forge-ecs/utility-ai test
```

[Исходники пакета](https://github.com/VitProg/forge-ecs/tree/main/packages/utility-ai/src) · [README пакета](https://github.com/VitProg/forge-ecs/tree/main/packages/utility-ai)
