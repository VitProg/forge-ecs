# @forge-ecs/grid

[English](README.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Changelog](CHANGELOG.md)

Geometría de cuadrícula discreta y ocupación exclusiva de celdas para colocación, tácticas y simulaciones. La aplicación define las reglas de terreno y movimiento.

## Instalación

Node.js 22+

```sh
npm install @forge-ecs/grid
```

## Colocar y mover una huella

```ts
import { createOccupancyGrid, footprintAt } from '@forge-ecs/grid';

const grid = createOccupancyGrid(6, 5);
const shape = [
    [0, 0],
    [1, 0],
    [0, 1],
] as const;
const placed = grid.place('house', footprintAt(2, 1, shape, 1));

if (!placed) {
    throw new Error('Placement failed');
}

console.log(grid.ownerAt(2, 1), placed.revision);
const conflict = grid.place('tower', [[2, 1]]);

console.log(conflict === null); // true
const moved = grid.place('house', footprintAt(4, 2, shape));

console.log(moved?.added, grid.remove('house')?.removed);
```

## Modelo de datos

Límites y errores

## API

| API                                                                       | Comportamiento                                                                                                                                                                         |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createOccupancyGrid(width, height)` / `new OccupancyGrid(width, height)` | Crea una cuadrícula vacía con revisión 0.                                                                                                                                              |
| `cellIndex(width, height, x, y)`                                          | Devuelve un índice o `null` si los datos son inválidos.                                                                                                                                |
| `footprintAt(x, y, offsets, quarterTurns = 0)`                            | Gira los desplazamientos alrededor del ancla y los traslada. Un giro transforma `[dx, dy]` en `[-dy, dx]`; se permiten giros negativos.                                                |
| `width`, `height`, `revision`                                             | Lee las dimensiones y la revisión de ocupación.                                                                                                                                        |
| `ownerAt(x, y)` / `ownerAtIndex(index)`                                   | Devuelve el propietario o `null` para una posición libre o inválida.                                                                                                                   |
| `place(owner, footprint)`                                                 | Reemplaza toda la huella de forma atómica. Devuelve `GridChange` o `null` por propietario inválido, huella vacía, duplicados, límites o conflictos.                                    |
| `setOccupant(indices, owner)`                                             | Ocupa los índices indicados. `null` los libera, incluso si pertenecen a distintos propietarios. Devuelve `false` por índices inválidos o duplicados, propietario inválido o conflicto. |
| `remove(owner)`                                                           | Libera toda la huella y devuelve el cambio o `null` si no existe. Una modificación incrementa la revisión una vez, una operación sin cambios la conserva.                              |

## Cada celda tiene como máximo un propietario. Los propietarios son cadenas no vacías o enteros seguros. Las coordenadas empiezan en cero. El índice es `y * width + x`. `GridPoint` es una tupla `[x, y]` de solo lectura. `GridChange` contiene `revision` y las listas de índices `added` y `removed`.

Las dimensiones deben ser enteros seguros positivos y su producto debe ser seguro. El constructor lanza `RangeError` si son inválidas. `footprintAt` lanza `RangeError` por coordenadas, desplazamientos o giros inválidos y desbordamiento. Una colocación fallida conserva la cuadrícula. La aplicación gestiona la transitabilidad, las rutas y la persistencia.
