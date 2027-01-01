# Índice espacial

[Historial de cambios](changelog/spatial.md)

`@forge-ecs/spatial` añade una cuadrícula hash uniforme 2D para encontrar enemigos, objetos y otras entidades puntuales cercanas. El paquete se vincula a un `World`, lee coordenadas desde un componente tipado y conserva identidades de entidad seguras frente a reutilización de generaciones.

## Instalación

```sh
pnpm add @forge-ecs/core @forge-ecs/spatial
```

## Crear un índice

Registra el componente y los tags antes de `ecs.initialize()`. El paquete no los registra por la aplicación.

```ts
import { F32, createWorld, numericComponent, tag } from '@forge-ecs/core';
import { createSpatialIndex } from '@forge-ecs/spatial';

const Position = numericComponent({
    x: F32,
    y: F32,
});
const Hostile = tag({ name: 'Hostile' });
const Pickup = tag({ name: 'Pickup' });

const ecs = createWorld();

ecs.types
    .component(Position)
    .tag(Hostile)
    .tag(Pickup);

const spatial = createSpatialIndex(ecs, {
    position: Position,
    readPosition(position) {
        return position;
    },
    cellSize: 8,
});

ecs.initialize();

const drone = ecs
    .newEntity()
    .set(Position, { x: 4, y: 3 })
    .setTag(Hostile);
const crate = ecs
    .newEntity()
    .set(Position, { x: 11, y: 2 })
    .setTag(Pickup);

spatial.update(drone);
spatial.update(crate);
```

`readPosition` recibe `Readonly<T>` y devuelve `{ x, y }`. Se ejecuta una vez por `update`. Si lanza una excepción o devuelve coordenadas no válidas, la entrada válida anterior de esa entidad se conserva. El reader debe ser síncrono y no debe llamar a métodos del mismo índice.

## Componentes numéricos

`numericComponent({ x: F32, y: F32 })` funciona con la misma API del índice, como muestra el ejemplo anterior. `Entity.read()` devuelve una vista numérica de solo lectura vinculada a las columnas tipadas. El índice lee las dos coordenadas y las guarda en su propia entrada durante `update`, por lo que el reader puede devolver `position` directamente. El índice actualiza una entidad por llamada y no usa `forEachColumns` para actualizaciones bulk. Después de cambiar `entity.ref(Position)`, llama a `spatial.update(entity)`. `F32` usa precisión `Float32Array` y `F64` usa precisión `Float64Array`. Los componentes normales creados con `component()` también son compatibles.

Ejemplo ejecutable: [spatial-search.ts](https://github.com/VitProg/forge-ecs/blob/main/packages/spatial/examples/spatial-search.ts).

## Consultar centros de puntos

```ts
const hostiles = spatial.queryRadius({ x: 0, y: 0 }, 6, {
    allTags: [Hostile],
});
const closestPickup = spatial.nearest({ x: 0, y: 0 }, 20, {
    allTags: [Pickup],
});
const anyHostile = spatial.anyInRadius({ x: 0, y: 0 }, 12, {
    allTags: [Hostile],
});
```

El radio incluye su límite. El radio cero coincide con una entrada en el mismo punto. `allTags` es un filtro all-of, por lo que la entidad debe tener todos los `TagDef` indicados. `exclude` omite una identidad exacta.

Cada llamada a `queryRadius` devuelve un array nuevo. No se garantiza el orden. `nearest` devuelve la entidad más cercana dentro de `maxRadius` o `undefined`. No se garantiza qué entidad gana si las distancias son iguales. Las distancias usan `Math.hypot` para evitar el overflow al elevar coordenadas finitas grandes al cuadrado.

La cuadrícula indexa centros de puntos. No almacena radios de colisión ni comprueba el solapamiento de discos.

## Mantener el índice sincronizado

El paquete no observa escrituras como `entity.ref(Position).x = value`. Llama a `spatial.update(entity)` después de cambiar la posición y a `spatial.remove(entity)` cuando la entidad se destruye o sale del índice. La eliminación compara la identidad completa de world/epoch/id/generation, por lo que una referencia obsoleta no elimina una entidad nueva que reutilice el slot.

Las consultas resuelven cada `EntityGID` guardado a través del world y omiten registros obsoletos. `World.reset()` cambia el epoch y conserva los sistemas y recursos registrados. Después de reset o de cargar un snapshot, reconstruye el índice explícitamente:

```ts
import { all } from '@forge-ecs/core';

spatial.clear();

for (const entity of ecs.query(all(Position))) {
    spatial.update(entity);
}
```

Aplica durante la reconstrucción las reglas del juego para incluir entidades. El paquete no instala hooks ocultos para reset/load ni un sistema de sincronización completa.

Llama a `spatial.dispose()` cuando ya no necesites el índice, preferiblemente antes de `ecs.dispose()`. La operación elimina sus entradas. Las llamadas posteriores al índice lanzan `Error`. El world no dispone automáticamente este índice.

## Límites y coste

`cellSize` debe ser positivo y finito. Los puntos, radios y coordenadas de celda resultantes deben mantenerse en el rango numérico finito y seguro. Las coordenadas negativas se asignan con `Math.floor(coord / cellSize)`.

`maxCellsPerQuery` limita las celdas del rectángulo de búsqueda. El valor predeterminado es 16 384 como política de protección finita, no como umbral de rendimiento medido. Al superar el límite, la consulta lanza `RangeError` sin resultado parcial.

El coste depende de las celdas visitadas y de las entradas que contienen. Una celda densa puede acercar el trabajo a un recorrido completo. La sincronización actual es manual. Un adaptador que recorra todo el query costaría O(N) por tick y queda fuera de esta versión.

## Comprobaciones de desarrollo

```sh
pnpm --filter @forge-ecs/spatial typecheck
pnpm --filter @forge-ecs/spatial test
pnpm --filter @forge-ecs/spatial example
```

[Código fuente](https://github.com/VitProg/forge-ecs/tree/main/packages/spatial) · [README del paquete](https://github.com/VitProg/forge-ecs/tree/main/packages/spatial/README.es.md)

## Actualizaciones de grupos y resultados reutilizables

updateMany(entities) actualiza el conjunto recibido en orden y conserva las demás entradas. Agrupa llamadas normales a update; no observa cambios ECS automáticamente ni recorre directamente las columnas numéricas. Si el iterador o la lectura fallan, las actualizaciones anteriores siguen aplicadas.

queryRadiusInto(center, radius, target, options) vacía y rellena su array con coincidencias exactas. queryCandidatesInto aplica los mismos filtros de etiquetas y exclude, pero devuelve candidatos de celdas sin comprobar la distancia exacta; el consumidor realiza su prueba geométrica. El resultado no implica orden por distancia.

El índice conserva la última posición publicada. Llame a update o updateMany después de cambiar coordenadas. Eliminar el componente de posición no borra automáticamente la entrada: use remove. Las entidades destruidas se filtran mediante su identidad exacta.
