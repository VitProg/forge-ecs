# Chrome DevTools

ForgeECS DevTools — панель Chrome для чтения явно зарегистрированных миров. Дополнительный адаптер создаёт development bridge и ограниченные журналы диагностики.

## Установка

Установите адаптер рядом с core приложения. Core 0.5.0 поддерживает публичные запросы и метки приложения. Для ограниченных native scans и наблюдения dispatch требуется core 0.5.2.

```sh
npm install --save-dev @forge-ecs/devtools@0.1.0
```

```sh
npm install @forge-ecs/core@0.5.2
```

## Интеграция с Vite

Этот модуль владеет миром. Вызовите dispose при остановке приложения. Vite HMR также освобождает ресурсы и отменяет подключение после незавершённого импорта. В существующем приложении оставьте владение миром его жизненному циклу.

```ts
import {
    all,
    component,
    createWorld,
    event,
    resource,
    state,
    type SystemFunction,
} from '@forge-ecs/core';

const world = createWorld();
const Position = component(
    () => {
        return { x: 0 };
    },
    { name: 'Position' },
);
const Settings = resource<{ speed: number }>({ name: 'Settings' });
const Pulse = event<number>({ name: 'Pulse' });
const Simulation = state({
    stableId: 'demo.simulation',
    createData: () => {
        return { ticks: 0 };
    },
});

world.types.component(Position);
world.setResource(Settings, { speed: 2 });
const simulation = world.state.register(Simulation);

world.newEntity()
    .set(Position, { x: 0 });

const move: SystemFunction = (dt, ecs) => {
    const speed = ecs.getResource(Settings).speed;

    ecs.query(all(Position))
        .forEachStableEntityComponents((_entity, p) => {
            p.x += speed * dt;
        });
};
let measuredMove: SystemFunction | undefined;

world.systems.addUpdate((dt, ecs) => {
    return (measuredMove ?? move)(dt, ecs);
});
world.systems.addRateLimitedUpdate(1, () => {
    const ticks = simulation.read().ticks + 1;

    simulation.set('ticks', ticks);
    world.sendEvent(Pulse, ticks);
});
world.initialize();

let stopped = false;
let connection: { dispose(): void } | undefined;

if (import.meta.env.DEV && typeof window !== 'undefined') {
    void import('@forge-ecs/devtools')
        .then(({ attachDevtools }) => {
            if (stopped) {
                return;
            }

            const devtools = attachDevtools({
                enabled: true,
                worlds: [
                    {
                        world,
                        label: 'Game',
                        observeCore: true,
                        descriptors: [{ id: 'position', definition: Position }],
                        resources: [
                            { id: 'settings', definition: Settings },
                            {
                                id: 'simulation',
                                definition: Simulation.resource,
                                stateId: 'simulation',
                            },
                        ],
                        states: [{ id: 'simulation', definition: Simulation }],
                        events: [{ id: 'pulse', definition: Pulse }],
                        systems: [{ id: 'move', label: 'Movement', phase: 'update' }],
                    },
                ],
            });

            connection = devtools;
            measuredMove = devtools.instrumentSystem(
                devtools.worldId(world)!,
                'move',
                move,
            );
        })
        .catch(console.error);
}

export function dispose() {
    if (stopped) {
        return;
    }

    stopped = true;
    measuredMove = undefined;
    connection?.dispose();
    world.dispose();
}
import.meta.hot?.dispose(dispose);
// The host loop calls world.update(dt) and world.late(dt).
```

## Регистрация и запись

Задавайте стабильные ID дескрипторов, состояний, ресурсов, событий и систем. ID уникальны внутри каталога. Для ресурса состояния укажите stateId и соответствующий токен resource. Доверенный project задаёт представление, present различает отсутствующий ресурс и undefined, revision(entity) отслеживает изменения индексов Multi. addWorld возвращает регистрацию с dispose.

Явно включайте Events History, State Change Log или Systems profiling. Lease действует 30 секунд, чтение его не продлевает. Native наблюдение показывает стадии send и dispatch, включая отправку без получателей. Оно не отслеживает каждое присваивание. Для старого core recordEvent и captureState дают явные метки приложения и наблюдения. Время систем относится к синхронным вызовам обёрток. instrumentDefinition возвращает фабрику системы core. Для rate-limited системы оборачивайте внутренний callback.

## Работа в Chrome

Когда ZIP расширения появится в GitHub Releases проекта, скачайте и распакуйте его. Откройте chrome://extensions, включите Developer mode и выберите Load unpacked для папки с manifest.json. Откройте DevTools страницы и вкладку ForgeECS. Выберите мир, исследуйте сущности и связи, запросы, Resources, State, Events и Systems. Запись включается вручную. Pause останавливает отображение, Stop выключает запись, Clear view очищает локальный список. В Settings можно добавить URL известного прямого iframe. Дубликаты, вложенные frames и workers не поддерживаются. Публикация в Chrome Web Store не предполагается.

[GitHub Releases](https://github.com/VitProg/forge-ecs-devtools/releases)

## Production-сборка

Защищайте dynamic import compile-time условием. В esbuild задайте `DEVTOOLS_ENABLED` через define как true для development и false для production. В webpack используйте DefinePlugin с тем же литералом и production mode. Защищайте импорт и регистрацию. Проверяйте все chunks, source maps и граф модулей, а также отсутствие bridge на production-странице. Development и HMR teardown проверяйте отдельно. При SSR обращайтесь к браузерным globals только после запуска клиента.

В отдельном entry-модуле объявите флаг сборки и используйте тот же жизненный цикл подключения и освобождения.

```ts
declare const DEVTOOLS_ENABLED: boolean;

if (DEVTOOLS_ENABLED && typeof window !== 'undefined') {
    // Load and attach the adapter using the lifecycle shown above.
}
```

```sh
npx esbuild src/main.ts --bundle --splitting --format=esm --define:DEVTOOLS_ENABLED=true --outdir=dist-dev
npx esbuild src/main.ts --bundle --splitting --format=esm --define:DEVTOOLS_ENABLED=false --outdir=dist-prod
```

```js
// webpack.config.mjs
import webpack from 'webpack';

export default (_env, argv) => {
    return {
        mode: argv.mode ?? 'production',
        entry: './src/main.ts',
        plugins: [
            new webpack.DefinePlugin({
                DEVTOOLS_ENABLED: JSON.stringify(argv.mode === 'development'),
            }),
        ],
    };
};
```

## Ограничения и безопасность

Handle содержит идентичность сессии, мира, эпохи и поколения. Изменение структуры инвалидирует курсоры. Native scans ограничивают посещённые slots или связи. Старые запросы и adjacency могут копировать всю коллекцию и сообщают стоимость. Индексы Multi без revision нестабильны. Журналы ограничены 1000 записями и 1 MiB на поток, пропуски видны. Snapshot не вызывает getters и toJSON, но проекторы и proxy traps могут выполнять код. Не подключайте bridge в production.

## Справка

Bridge использует протокол версии 1. Импорт @forge-ecs/devtools/protocol даёт wire-типы и константы без адаптера. Сам импорт адаптера не подключает bridge. См. [справочник API](23-api-reference.md), [установку](02-installation.md) и [native API наблюдения](devtools-observation.md).
