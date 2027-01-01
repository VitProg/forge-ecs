# 2D inverse kinematics

[История изменений](changelog/ik.md)

`@forge-ecs/ik` — самостоятельная TypeScript-библиотека для 2D-цепочек фиксированного размера. Она предоставляет FABRIK-подобный решатель с ограничениями суставов и не зависит от Forge ECS или графического движка.

## Базовый пример

```ts
import { createChain2D } from '@forge-ecs/ik';

const chain = createChain2D({
    base: { x: 0, y: 0 },
    baseDirection: { x: 1, y: 0 },
    segments: [
        { length: 1, minAngle: -Math.PI, maxAngle: Math.PI },
        { length: 1, minAngle: -Math.PI, maxAngle: Math.PI },
    ],
});

const result = chain.solve({ x: 1, y: 1 });
const endEffector = chain.getJoint(chain.jointCount - 1);
```

Используется декартова система координат с положительным направлением Y вверх. Углы задаются в радианах, положительное значение соответствует повороту против часовой стрелки. `minAngle` и `maxAngle` каждого звена отсчитываются относительно предыдущего звена. Для первого звена опорным направлением служит `baseDirection`. Конфигурация копируется при создании цепочки.

`solve(target, options?)` возвращает `reached`, ошибку конечной точки `error` и число `iterations`. Успех фиксируется, только если измеренная ошибка конечной точки укладывается в допуск. Число итераций ограничено. Ограничения суставов и недостижимая цель могут помешать её достичь. Ограниченный FABRIK не обещает глобально оптимальную позу. `setBase` переносит текущую позу, а `resetPose` возвращает цепочку в исходную позу. `getJoint` и `base` возвращают отдельные снимки точек. В процессе решения переиспользуются внутренние координатные буферы, getters и результаты принадлежат вызывающему коду.

## Примеры

В пакете есть пример командной строки Node и интерактивная рука на Canvas2D. Из `packages/ik` выполните:

```sh
corepack pnpm run example
corepack pnpm run build
node examples/browser/serve.mjs
```

Браузерный сервер слушает только `127.0.0.1:4178`. Откройте `http://127.0.0.1:4178/` и перетаскивайте цель мышью или touch. Пример показывает руку из трёх ограниченных звеньев и текущую ошибку конечной точки.

Исходник браузерного примера: [`arm-canvas.ts`](https://github.com/VitProg/forge-ecs/blob/main/packages/ik/examples/browser/arm-canvas.ts).

Полные ограничения входных данных описаны в [README пакета](https://github.com/VitProg/forge-ecs/tree/main/packages/ik). Лицензия пакета — MIT.
