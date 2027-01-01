# @forge-ecs/inventory

[English](README.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Changelog](CHANGELOG.md)

Registra cantidades de recursos en almacenes con nombre. Reserva varios recursos de forma atómica y después consúmelos o muévelos a otro almacén.

## Instalación

Node.js 22+

```sh
npm install @forge-ecs/inventory
```

## Reservar y transferir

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

## Modelo de datos

Límites y errores

## API

| API                                                | Comportamiento                                                                                                                                                        |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `new Inventory()`                                  | Crea un inventario independiente.                                                                                                                                     |
| `createStorage(id)` / `hasStorage(id)`             | Crea un almacén vacío, devuelve false si existe, o comprueba su existencia.                                                                                           |
| `removeStorage(id)`                                | Elimina un almacén vacío sin reservas; devuelve false si falta o tiene recursos.                                                                                      |
| `amount(id, resource)` / `available(id, resource)` | Devuelve la cantidad total o libre respectivamente. Un almacén o recurso desconocido devuelve 0.                                                                      |
| `deposit(id, resource, amount)`                    | Añade a un almacén existente. Devuelve false si falta; admite cero.                                                                                                   |
| `reserve(requests)`                                | Devuelve un token para todo el grupo o `undefined` si faltan recursos. Puede abarcar varios almacenes.                                                                |
| `commit(token, destination?)`                      | Consume la reserva o la mueve al destino. Las reservas ya situadas allí se liberan. Devuelve false por token inválido o destino inexistente.                          |
| `release(token)`                                   | Libera la reserva. Devuelve false para tokens ajenos o usados.                                                                                                        |
| `transfer(from, to, resource, amount)`             | Mueve recursos disponibles al instante. Devuelve false si falta un almacén o la cantidad es insuficiente. Transferir al mismo almacén no cambia nada si hay recursos. |

## `InventoryRequest` contiene `storageId`, `resource` y `amount`. `InventoryToken` es un objeto opaco de un solo uso vinculado a su inventario. `amount` incluye las reservas y `available` las descuenta. Las solicitudes duplicadas se suman antes de comprobar la disponibilidad.

Las claves deben ser cadenas no vacías o se lanza `TypeError`. Las cantidades deben ser enteros seguros no negativos. Las reservas requieren cantidades positivas y un grupo no vacío. Las cantidades inválidas y el desbordamiento lanzan `RangeError` antes de modificar datos. Una reserva fallida no cambia nada y un commit fallido mantiene activo el token. Los datos viven en memoria.
