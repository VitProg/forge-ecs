# @forge-ecs/inventory

[English](https://forge-ecs.vikbite.eu/inventory) · [Русский](https://forge-ecs.vikbite.eu/ru/inventory) · [Español](https://forge-ecs.vikbite.eu/es/inventory)

Registra cantidades en almacenes identificados. Reserva varios recursos o almacenes en una operación y luego consume la reserva o transfiérela al destino.

## Preparación

Usa Node.js 22 o posterior. Desde la raíz del repositorio instala las dependencias y ejecuta los ejemplos.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm --filter @forge-ecs/inventory example
corepack pnpm --filter @forge-ecs/inventory test
```

El paquete funciona sin ForgeECS Core. Para probar un paquete local en otro proyecto, instálalo con `npm install ./forge-ecs-inventory-0.1.1.tgz`.

## API

| API                                    | Comportamiento                                                                                                                                          |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createStorage(id)`                    | Crea un almacén vacío. Devuelve false si el ID ya existe.                                                                                               |
| `hasStorage(id)`                       | Comprueba si existe un almacén.                                                                                                                         |
| `removeStorage(id)`                    | Elimina un almacén vacío sin reservas activas. Devuelve false si no existe o contiene recursos.                                                         |
| `amount(id, resource)`                 | Lee la cantidad total, incluidas las reservas. Un recurso o almacén desconocido devuelve 0.                                                             |
| `available(id, resource)`              | Lee la cantidad disponible tras descontar las reservas activas. Un recurso o almacén desconocido devuelve 0.                                            |
| `deposit(id, resource, amount)`        | Añade recursos a un almacén existente. Devuelve false si no existe.                                                                                     |
| `reserve(requests)`                    | Devuelve un token para todo el grupo o `undefined` si falta alguna cantidad. Si falla la reserva, las existencias quedan intactas.                      |
| `commit(token, destination?)`          | Consume la reserva. Con un destino, la transfiere de forma atómica. Devuelve false para un destino o token desconocido.                                 |
| `release(token)`                       | Libera la reserva. Un token ajeno o usado devuelve false.                                                                                               |
| `transfer(from, to, resource, amount)` | Transfiere recursos disponibles entre almacenes existentes. Devuelve `false` si falta algún almacén o la cantidad disponible en origen es insuficiente. |

`InventoryRequest` contiene `storageId`, `resource` y `amount`. `InventoryToken` es un token opaco.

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

## Reglas y errores

Las claves son cadenas no vacías. Las cantidades son enteros seguros no negativos y cada entrada de reserva debe ser positiva. Una reserva vacía o una cantidad inválida lanza `RangeError`. Una clave inválida lanza `TypeError`. Las entradas del mismo recurso y almacén se suman antes de comprobar la disponibilidad. El desbordamiento lanza `RangeError` antes de modificar datos.

Reservar reduce `available` y conserva `amount`. Liberar la reserva vuelve a dejar la cantidad disponible en el origen. Una llamada correcta a `commit` sin destino consume la cantidad reservada. Con destino, las cantidades ya reservadas allí se liberan y las de otros almacenes se trasladan al destino. Si `commit` falla, el token y su reserva permanecen activos. Conserva el objeto del token de `reserve` hasta que el consumo o la liberación termine correctamente. Las copias, los tokens de otra instancia y los tokens usados no cambian las existencias.

`Inventory` funciona de forma síncrona y guarda los datos en memoria. La aplicación define qué representan las unidades, la duración de las reservas y cómo guardar los datos. Usa `transfer` para un movimiento inmediato. Si un encargo necesita retener materiales hasta su recogida, haz primero una reserva.

## Ejemplos

El ejemplo de fabricación reserva madera y hierro antes de consumirlos. El ejemplo de carga mueve mineral a un camión, cancela la entrega, devuelve la carga y vuelve a intentarlo.

[Crafting](https://github.com/VitProg/forge-ecs/blob/main/packages/inventory/examples/crafting.ts) · [Cargo](https://github.com/VitProg/forge-ecs/blob/main/packages/inventory/examples/cargo.ts)
