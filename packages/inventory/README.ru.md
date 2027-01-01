# @forge-ecs/inventory

[English](README.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Changelog](CHANGELOG.md)

Учитывайте ресурсы в именованных хранилищах. Атомарно резервируйте несколько ресурсов, затем списывайте их или переносите в другое хранилище.

## Установка

Node.js 22+

```sh
npm install @forge-ecs/inventory
```

## Резервирование и перенос

```ts
import { Inventory } from '@forge-ecs/inventory';

const inventory = new Inventory();

inventory.createStorage('shelf');
inventory.createStorage('cart');
inventory.deposit('shelf', 'wood', 4);
inventory.deposit('shelf', 'stone', 2);
const token = inventory.reserve([
    { storageId: 'shelf', resource: 'wood', amount: 3 },
    { storageId: 'shelf', resource: 'stone', amount: 2 },
]);

if (token) {
    console.log(inventory.available('shelf', 'wood')); // 1

    if (!inventory.commit(token, 'cart')) {
        inventory.release(token);
    }
}

console.log(inventory.amount('cart', 'wood')); // 3
```

## Модель данных

Ограничения и ошибки

## API

| API                                                | Поведение                                                                                                                                                           |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `new Inventory()`                                  | Создаёт независимый экземпляр.                                                                                                                                      |
| `createStorage(id)` / `hasStorage(id)`             | Создаёт пустое хранилище, возвращая false при повторе, или проверяет наличие.                                                                                       |
| `removeStorage(id)`                                | Удаляет пустое хранилище без резервов. Возвращает false при отсутствии или непустом состоянии.                                                                      |
| `amount(id, resource)` / `available(id, resource)` | Возвращает общее или свободное количество соответственно. Неизвестное хранилище или ресурс дают 0.                                                                  |
| `deposit(id, resource, amount)`                    | Добавляет в существующее хранилище. Возвращает false при отсутствии, ноль допустим.                                                                                 |
| `reserve(requests)`                                | Возвращает токен всей группы или `undefined` при нехватке. Запросы могут охватывать разные хранилища.                                                               |
| `commit(token, destination?)`                      | Списывает резерв или переносит в целевое хранилище. Резерв в самом целевом хранилище освобождается. Возвращает false при неверном токене или отсутствии назначения. |
| `release(token)`                                   | Освобождает резерв. Возвращает false для чужого или использованного токена.                                                                                         |
| `transfer(from, to, resource, amount)`             | Сразу переносит свободный ресурс. Возвращает false при отсутствии хранилища или нехватке. Перенос в то же хранилище при наличии ресурса ничего не меняет.           |

## `InventoryRequest` содержит `storageId`, `resource`, `amount`. `InventoryToken` — непрозрачный одноразовый объект, действующий только в создавшем его экземпляре. `amount` включает резерв, `available` его вычитает. Повторные запросы суммируются до проверки наличия.

Ключи должны быть непустыми строками, иначе возникает `TypeError`. Количества должны быть неотрицательными безопасными целыми числами. Для резерва нужны положительные количества и непустая группа. Недопустимые количества и переполнение вызывают `RangeError` до изменений. Неудачный резерв ничего не меняет, неудачный commit сохраняет токен активным. Данные хранятся в памяти.
