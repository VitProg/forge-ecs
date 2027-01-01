# @forge-ecs/grid

[English](README.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Historial de cambios](CHANGELOG.es.md)

Geometría discreta y ocupación exclusiva de celdas para colocar objetos y para juegos por turnos. El paquete no tiene dependencias de ejecución. La aplicación define el terreno, la transitabilidad y los costes de movimiento.

## Colocar una huella

```ts
import { createOccupancyGrid, footprintAt } from '@forge-ecs/grid';

const grid = createOccupancyGrid(6, 5);
const house = [
    [0, 0],
    [1, 0],
    [0, 1],
] as const;
const placed = grid.place('house', footprintAt(2, 1, house, 1));

if (placed) {
    console.log(placed.revision, placed.added);
}

console.log(grid.ownerAt(1, 1));
```

## Coordenadas y propietarios

- `createOccupancyGrid(width, height)` y `new OccupancyGrid(width, height)` crean una cuadrícula vacía con revisión cero. Las dimensiones deben ser enteros seguros positivos y su producto debe ser un entero seguro. Las dimensiones inválidas provocan un `RangeError`.
- `cellIndex(width, height, x, y)` convierte coordenadas con base cero en el índice por filas `y * width + x`. Devuelve `null` si las dimensiones son inválidas, las coordenadas quedan fuera de la cuadrícula o no son enteros seguros.
- `footprintAt(x, y, offsets, quarterTurns = 0)` gira cada desplazamiento `GridPoint` y lo traslada a la celda de anclaje. Un cuarto de vuelta positivo convierte `[dx, dy]` en `[-dy, dx]`. Se permiten giros negativos. Los argumentos que no sean enteros seguros y el desbordamiento de coordenadas provocan un `RangeError`. Los límites y la ocupación se comprueban al colocar la huella.
- Un `GridOwner` es una cadena no vacía o un entero seguro. `ownerAt(x, y)` y `ownerAtIndex(index)` devuelven el propietario o `null` para una celda libre o una posición inválida.

## Ocupación y revisión

- `place(owner, footprint)` reemplaza de forma atómica toda la huella del propietario. Devuelve un `GridChange` con `revision` y los índices `added` y `removed`. Devuelve `null` si el propietario es inválido, la huella está vacía, repite una celda, sale de los límites o coincide con otro propietario.
- `remove(owner)` libera todas las celdas del propietario. Devuelve el cambio o `null` si el propietario no ocupa ninguna celda.
- `setOccupant(indices, owner)` ocupa solo los índices indicados. Pasa `null` para liberar esas celdas, incluso si pertenecen a varios propietarios. La operación devuelve `false` si el propietario es inválido, hay índices inválidos o duplicados, o se intenta ocupar una celda ajena. Si falla, la ocupación se conserva.
- Cada operación exitosa que modifica la ocupación incrementa `revision` exactamente una vez. Repetir la misma colocación devuelve listas de cambios vacías y conserva la revisión.

Ejecuta `corepack pnpm --filter @forge-ecs/grid example` desde la raíz del repositorio. El ejemplo de colocación gira un edificio e impide que se superponga con otro. El ejemplo táctico mueve una unidad y conserva la ocupación de la otra.
