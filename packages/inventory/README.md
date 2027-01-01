# @forge-ecs/inventory

[English](https://forge-ecs.vikbite.eu/inventory) · [Русский](https://forge-ecs.vikbite.eu/ru/inventory) · [Español](https://forge-ecs.vikbite.eu/es/inventory)

Track quantities in named storages. Reserve several resources or several storages as one operation, then consume the reservation or move it to a destination.

## Setup

Use Node.js 22 or later. From the repository root, install the workspace and run the examples.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm --filter @forge-ecs/inventory example
corepack pnpm --filter @forge-ecs/inventory test
```

The package runs independently of ForgeECS Core. To try a locally packed build in another project, install it with `npm install ./forge-ecs-inventory-0.1.1.tgz`.

## API

| API                                    | Behavior                                                                                                                                           |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createStorage(id)`                    | Creates an empty storage. Returns false if the ID already exists.                                                                                  |
| `hasStorage(id)`                       | Checks whether a storage exists.                                                                                                                   |
| `removeStorage(id)`                    | Removes an empty storage without active reservations. Returns false if missing or nonempty.                                                        |
| `amount(id, resource)`                 | Reads the total quantity, including held resources. An unknown storage or resource reads as 0.                                                     |
| `available(id, resource)`              | Reads the quantity available after subtracting active reservations. An unknown storage or resource reads as 0.                                     |
| `deposit(id, resource, amount)`        | Adds a quantity to an existing storage. Returns false if it does not exist.                                                                        |
| `reserve(requests)`                    | Returns a token for the whole group, or `undefined` if any requested quantity is unavailable. A failed reservation leaves every storage unchanged. |
| `commit(token, destination?)`          | Consumes the held resources. With a destination, moves them there atomically. Returns false for an unknown destination or an invalid token.        |
| `release(token)`                       | Releases the hold. A foreign or already used token returns false.                                                                                  |
| `transfer(from, to, resource, amount)` | Moves available resources between existing storages. Returns `false` if either storage is missing or the source lacks the available quantity.      |

`InventoryRequest` has `storageId`, `resource` and `amount`. `InventoryToken` is opaque.

```ts
import { Inventory } from '@forge-ecs/inventory';

const inventory = new Inventory();

inventory.createStorage('shelf');
inventory.deposit('shelf', 'wood', 4);
inventory.deposit('shelf', 'iron', 2);
const token = inventory.reserve([
    { storageId: 'shelf', resource: 'wood', amount: 3 },
    { storageId: 'shelf', resource: 'iron', amount: 2 },
]);

if (token) {
    inventory.commit(token);
}
```

## Rules and errors

Keys are nonempty strings. Quantities are nonnegative safe integers, and each reservation entry must be positive. Empty reservations and invalid quantities throw `RangeError`. Invalid keys throw `TypeError`. Duplicate entries for a storage and resource are added together before checking availability. Overflow throws `RangeError` before any change.

Reserving reduces `available` and leaves `amount` unchanged. Releasing makes the quantity available at its source again. A successful commit without a destination consumes the reserved quantity. With a destination, quantities held there are simply released and quantities from other storages are moved there. A failed commit leaves the token and its reservation active. Keep the token object from `reserve` until a successful commit or release. A copy, a token from another instance, or a token that has been used cannot change the inventory.

An `Inventory` is synchronous and in memory. The application defines the meaning of quantities, reservations across game phases, and persistence. Use `transfer` for an immediate move, or reserve first when a job needs to hold resources before pickup.

## Examples

The crafting example reserves wood and iron before consuming both. The cargo example moves ore into a truck, cancels a delivery, returns the cargo, and retries.

[Crafting](https://github.com/VitProg/forge-ecs/blob/main/packages/inventory/examples/crafting.ts) · [Cargo](https://github.com/VitProg/forge-ecs/blob/main/packages/inventory/examples/cargo.ts)
