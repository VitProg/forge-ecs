# @forge-ecs/jobs

[English](https://forge-ecs.vikbite.eu/jobs) · [Русский](https://forge-ecs.vikbite.eu/ru/jobs) · [Español](https://forge-ecs.vikbite.eu/es/jobs)

## Очередь рабочих заказов

Jobs хранит заказы симуляции или сервиса и защищает их от одновременного назначения нескольким исполнителям. Каждый исполнитель может держать один заказ в каждой очереди. Приложение выбирает доступные заказы и исполнителей, определяет приоритет, выполняет работу, учитывает ресурсы и сохраняет данные. Очередь синхронная и хранится в памяти.

## Когда использовать

Выбирайте Jobs для явного назначения и повторных попыток. Корневой экспорт подходит для headless-приложений и работы без ECS. Адаптер ECS освобождает назначения при удалении сущностей. Для выбора действий, маршрутов и резервирования ресурсов используйте логику приложения, [GOAP](https://forge-ecs.vikbite.eu/ru/goap) и [Inventory](https://forge-ecs.vikbite.eu/ru/inventory).

## Установка

Требуется Node.js 22 или новее. Для очереди достаточно основного пакета. Для адаптера ECS дополнительно установите Core как необязательную peer-зависимость.

```sh
npm install @forge-ecs/jobs
npm install @forge-ecs/jobs @forge-ecs/core
```

## Жизненный цикл

Заказ появляется в `queued`. Метод `claim` переводит его в `claimed` и возвращает токен. `complete` переводит заказ в `completed`, а `cancel` — в `cancelled` или обратно в `queued` при `requeue = true`. `discard` отменяет заказ в очереди. Закрытые записи хранятся в пределах лимита истории.

## Пример без ECS

```ts
import { Jobs } from '@forge-ecs/jobs';

const jobs = new Jobs<{ part: string }, string>();
const repair = jobs.enqueue({ part: 'antenna' });
const first = jobs.claim(repair, 'drone-a');

if (first) {
    jobs.cancel(first, true);
}

const replacement = jobs.claim(repair, 'drone-b');

if (replacement) {
    jobs.complete(replacement);
}

console.log(jobs.status(repair));
```

## API очереди

| API                                        | Поведение                                                                                                                                                                 |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `new Jobs<T, WorkerId>(options?)`          | Создаёт независимую очередь. `T` задаёт данные, `WorkerId` по умолчанию равен `number` и допускает `number \| string`. Некорректный `historyLimit` вызывает `RangeError`. |
| `enqueue(data): number`                    | Добавляет заказ в очередь и возвращает числовой ID. Данные хранятся по ссылке.                                                                                            |
| `claim(jobId, workerId): JobToken \| null` | Назначает ожидающий заказ свободному исполнителю. Возвращает `null`, если заказ отсутствует, уже не ожидает назначения или исполнитель занят.                             |
| `isCurrent(token): boolean`                | Проверяет исходный объект токена для активного назначения.                                                                                                                |
| `complete(token): boolean`                 | Закрывает назначение со статусом `completed`. Возвращает `false` для устаревшего или неверного токена.                                                                    |
| `cancel(token, requeue = false): boolean`  | Отменяет назначение со статусом `cancelled` или возвращает заказ в `queued` при `true`. Освобождает исполнителя. Возвращает `false` для неверного токена.                 |
| `discard(jobId): boolean`                  | Отменяет ожидающий заказ. Возвращает `false`, если заказ отсутствует или уже не находится в очереди.                                                                      |
| `status(jobId): JobStatus \| undefined`    | Возвращает статус или `undefined`, если записи нет или она вытеснена из истории.                                                                                          |
| `snapshot(): readonly JobSnapshot[]`       | Возвращает записи в порядке постановки с полями `id`, `data`, `status`, `workerId`. Закрытая запись сохраняет ID исполнителя, возвращённая в очередь получает `null`.     |

## Типы и владение токеном

`JobWorkerId` — `number | string`. `JobToken<WorkerId>` содержит `jobId`, `workerId` и `assignment`. Сохраняйте замороженный объект, полученный от `claim`. Проверка использует идентичность объекта. Копии, токены другой очереди и прежних назначений отклоняются даже при совпадении полей. `JobStatus` принимает `queued`, `claimed`, `completed` или `cancelled`. `JobSnapshot<T, WorkerId>` описывает запись снимка. `JobsOptions.historyLimit` принимает неотрицательное безопасное целое, по умолчанию `JOB_HISTORY_LIMIT` (64). Ноль сразу удаляет закрытые записи. Активные заказы лимитом истории не удаляются.

## Адаптер ForgeECS

Импортируйте `createJobsEcs` из `@forge-ecs/jobs/ecs` и установите `@forge-ecs/core@^0.5.0`. Создайте адаптер до `world.initialize()`, чтобы зарегистрировать компонент и систему очистки. Передайте стабильный уникальный `workerId(entity)` для очереди. Вызывайте методы адаптера для его назначений вне стабильных запросов, где разрешены структурные изменения.

```ts
import { createWorld } from '@forge-ecs/core';
import { Jobs } from '@forge-ecs/jobs';
import { createJobsEcs } from '@forge-ecs/jobs/ecs';

const world = createWorld();
const jobs = new Jobs<{ part: string }>();
const assignments = createJobsEcs(world, jobs, {
    workerId: (entity) => {
        return entity.id;
    },
});

world.initialize();

try {
    const job = jobs.enqueue({ part: 'antenna' });
    const first = world.newEntity();
    const token = assignments.claim(job, first);

    if (token) {
        first.destroy();
        const replacement = assignments.claim(job, world.newEntity());

        if (replacement) {
            assignments.complete(replacement);
        }
    }
} finally {
    world.dispose();
}
```

| API                                             | Поведение                                                                                                                                                                                                              |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createJobsEcs(world, queue, options): JobsEcs` | Связывает очередь с миром. `JobsEcsOptions` требует `workerId` и принимает `requeueOnRemove` (по умолчанию `true`).                                                                                                    |
| `claim(jobId, entity): JobToken \| null`        | Назначает заказ живой сущности своего мира. Возвращает `null` для чужой или удалённой сущности, занятого исполнителя, недоступного заказа или закрытого адаптера.                                                      |
| `complete(token): boolean`                      | Завершает назначение этого адаптера и удаляет маркер сущности. Возвращает `false` для неизвестного или устаревшего токена.                                                                                             |
| `cancel(token, requeue?): boolean`              | Освобождает назначение. При `true` возвращает заказ в очередь, по умолчанию отменяет. Возвращает `false` для неизвестного или устаревшего токена.                                                                      |
| `dispose(): void`                               | Освобождает только назначения этого адаптера. Повторный вызов безопасен. Удаление сущности и освобождение мира также снимают назначения, возвращая их в очередь по умолчанию или отменяя при `requeueOnRemove: false`. |

Экспортируемые типы `JobsEcs<WorkerId>` и `JobsEcsOptions<WorkerId>` описывают адаптер. Клон сущности не наследует назначение. Если структурное изменение отклонено, назначение можно повторить. Закрывайте назначения адаптера его методами, чтобы удалить также маркер сущности.

## Примеры в репозитории

В примере ремонта заказ переходит другому дрону после удаления сущности. Складской пример выбирает ожидающие заказы по приоритету приложения.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm --filter @forge-ecs/core build
corepack pnpm --filter @forge-ecs/jobs example
corepack pnpm --filter @forge-ecs/jobs test
```
