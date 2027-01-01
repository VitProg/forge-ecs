# @forge-ecs/inventory

[English](README.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Changelog](CHANGELOG.md)

Track resource quantities in named storages. Reserve several resources atomically, then consume them or move them to another storage.

## Install

Node.js 22+

```sh
npm install @forge-ecs/inventory
```

## Reserve and transfer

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

## Data model

Limits and errors

## API

| API                                                | Behavior                                                                                                                                                            |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `new Inventory()`                                  | Creates an independent inventory.                                                                                                                                   |
| `createStorage(id)` / `hasStorage(id)`             | Creates empty storage, returning false for duplicates, or checks existence.                                                                                         |
| `removeStorage(id)`                                | Removes an empty storage without holds; returns false if missing or nonempty.                                                                                       |
| `amount(id, resource)` / `available(id, resource)` | Returns total or unreserved quantity respectively. Unknown storage or resource reads as 0.                                                                          |
| `deposit(id, resource, amount)`                    | Adds to an existing storage. Returns false if missing; zero is allowed.                                                                                             |
| `reserve(requests)`                                | Returns a token for the whole group or `undefined` if insufficient. Requests may span storages.                                                                     |
| `commit(token, destination?)`                      | Consumes held resources or moves them to the destination. Holds already in the destination are released. Returns false for an invalid token or missing destination. |
| `release(token)`                                   | Releases a hold. Returns false for a foreign or used token.                                                                                                         |
| `transfer(from, to, resource, amount)`             | Immediately moves available resources. Returns false if a storage is missing or availability is insufficient. Moving to the same storage is a no-op when available. |

## `InventoryRequest` contains `storageId`, `resource` and `amount`. `InventoryToken` is an opaque, single-use object tied to its creating inventory. `amount` includes held quantities; `available` excludes them. Duplicate requests are summed before availability is checked.

Keys must be nonempty strings or methods throw `TypeError`. Quantities must be nonnegative safe integers; reservation entries must be positive and the group nonempty. Invalid quantities and overflow throw `RangeError` before changes. A failed reservation changes nothing. A failed commit leaves the token active. Storage and reservations live in memory.
