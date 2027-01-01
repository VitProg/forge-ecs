# @forge-ecs/jobs

[English](https://forge-ecs.vikbite.eu/jobs) · [Русский](https://forge-ecs.vikbite.eu/ru/jobs) · [Español](https://forge-ecs.vikbite.eu/es/jobs)

Jobs хранит типизированные заказы и выдаёт каждый заказ одному исполнителю. У исполнителя может быть одно активное назначение на очередь. Приложение определяет, кому подходит заказ, как учитывать приоритет и что делать с ресурсами при выполнении работы.

## Выдача и повторное назначение

Корневой экспорт работает без браузера и ForgeECS Core. Требуется Node.js 22 или новее. В примере заказ возвращается в очередь после потери связи с первым дроном.

Чтобы проверить локально упакованную сборку в другом проекте, установите её командой `npm install ./forge-ecs-jobs-0.1.1.tgz`. Для ECS-адаптера также установите ForgeECS Core.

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
```

### API очереди

| API                               | Поведение                                                                                                                                           |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `new Jobs<T, WorkerId>(options?)` | Создаёт независимую очередь. Данные заказа имеют тип `T`. ID исполнителей по умолчанию числовые, также можно использовать строки.                   |
| `enqueue(data)`                   | Сохраняет данные и возвращает числовой ID заказа в очереди.                                                                                         |
| `claim(jobId, workerId)`          | Возвращает токен назначения. Если заказ отсутствует, недоступен или исполнитель уже занят в этой очереди, возвращает `null`.                        |
| `isCurrent(token)`                | Проверяет, что исходный объект токена всё ещё соответствует активному назначению.                                                                   |
| `complete(token)`                 | Закрывает назначение со статусом `completed`. Для недействительного токена возвращает `false`.                                                      |
| `cancel(token, requeue = false)`  | Закрывает назначение со статусом `cancelled` или возвращает заказ в `queued` при `requeue = true`. Для недействительного токена возвращает `false`. |
| `discard(jobId)`                  | Отменяет заказ в очереди. Возвращает `false`, если заказ отсутствует или уже покинул очередь.                                                       |
| `status(jobId)`                   | Возвращает `queued`, `claimed`, `completed`, `cancelled` или `undefined`, если заказа нет в очереди и истории.                                      |
| `snapshot()`                      | Возвращает известные заказы в порядке постановки. В каждой записи есть `id`, `data`, `status` и `workerId`.                                         |

Для завершения или отмены сохраните исходный объект токена. Копии, токены другой очереди и токены прежних назначений недействительны. Возврат в очередь освобождает исполнителя и сохраняет исходную позицию заказа в снимке. Данные заказа хранятся по ссылке. `historyLimit` принимает неотрицательное безопасное целое, значение по умолчанию — `JOB_HISTORY_LIMIT` (64). При нуле закрытые заказы удаляются сразу. Активные заказы сохраняются независимо от лимита истории.

## Привязка к сущностям ForgeECS

Для `@forge-ecs/jobs/ecs` требуется `@forge-ecs/core@^0.5.0`. Создайте адаптер до инициализации мира. Адаптер проверяет принадлежность исполнителя своему миру и освобождает заказ при удалении сущности. При освобождении адаптера или мира он освобождает все свои назначения. Параметр `requeueOnRemove: false` закрывает такие заказы.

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

const job = jobs.enqueue({ part: 'antenna' });
const worker = world.newEntity();
const token = assignments.claim(job, worker);

if (token) {
    assignments.complete(token);
}

world.dispose();
```

Передавайте стабильный ID сущности через `workerId`. Метод `claim(jobId, entity)` возвращает `null` для удалённой сущности или сущности другого мира, недоступного заказа, занятого исполнителя и закрытого адаптера. Завершайте и отменяйте назначения этого адаптера через `complete(token)` и `cancel(token, requeue?)`. Вызывайте их в местах, где ForgeECS разрешает структурные изменения, вне стабильного запроса. Копии сущности можно выдать собственный заказ.

`assignments.dispose()` освобождает только назначения этого адаптера. По умолчанию незавершённые заказы возвращаются в очередь. Очередь работает синхронно и хранится в памяти. Приложение выбирает и выполняет работу, определяет правила повторных попыток и сохранения заданий.

## Запуск примеров

В примере ремонта работа переходит к другому дрону после удаления сущности. На складе заявки отбираются по приоритету в headless-процессе.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm --filter @forge-ecs/core build
corepack pnpm --filter @forge-ecs/jobs example
corepack pnpm --filter @forge-ecs/jobs test
```
