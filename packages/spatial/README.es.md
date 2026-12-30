# @forge-ecs/spatial

Una pequeña cuadrícula hash uniforme 2D para encontrar enemigos, objetos u otras entidades puntuales cercanas en un mundo ForgeECS.

## Instalación

```sh
pnpm add @forge-ecs/core @forge-ecs/spatial
```

## Inicio rápido

```ts
import { F32, createWorld, numericComponent, tag } from '@forge-ecs/core';
import { createSpatialIndex } from '@forge-ecs/spatial';

const Position = numericComponent({
    x: F32,
    y: F32,
});
const Hostile = tag({ name: 'Hostile' });

const ecs = createWorld();

ecs.types
    .component(Position)
    .tag(Hostile);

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

spatial.updateMany([drone]);

const nearby = spatial.queryRadius({ x: 0, y: 0 }, 6, {
    allTags: [Hostile],
});
const nearest = spatial.nearest({ x: 0, y: 0 }, 20, {
    allTags: [Hostile],
});
const found = spatial.anyInRadius({ x: 0, y: 0 }, 6);
const reusableNearby = spatial.queryRadiusInto({ x: 0, y: 0 }, 6, []);

if (nearby[0] !== drone || nearest !== drone || !found || reusableNearby[0] !== drone) {
    throw new Error('Spatial lookup failed.');
}

spatial.dispose();
ecs.dispose();
```

`createSpatialIndex` recibe el `ComponentDef` de posición y un reader tipado. Llama a `update(entity)` después de mover una entidad y a `remove(entity)` cuando se elimina o deja el índice. El paquete no observa los cambios de campos del componente.

Eliminar el componente de posición no elimina automáticamente la entrada almacenada. Llama a `remove(entity)` cuando una entidad deba dejar de participar en consultas espaciales. Mientras la entidad no se destruya en el mundo o se quite del índice, las consultas usan su última posición indexada.

`updateMany(entities)` inserta o actualiza cada entidad en orden de iteración. Conserva las entradas omitidas, por lo que sirve para actualizar un subconjunto móvil. La operación es incremental, no atómica. Si la iteración o la lectura de posición falla, se conservan las actualizaciones anteriores y no se procesan las entidades restantes. Para reconstruir todo, llama a `clear()` y después a `updateMany()`.

## Componentes numéricos

`numericComponent({ x: F32, y: F32 })` funciona con la misma API del índice, como muestra el ejemplo anterior. `Entity.read()` devuelve una vista numérica de solo lectura vinculada a las columnas tipadas. El índice lee las dos coordenadas y las guarda en su propia entrada durante `update`, por lo que el reader puede devolver `position` directamente. Las actualizaciones bulk siguen leyendo cada posición mediante `Entity.read`. El índice no usa `forEachColumns` para acceso bulk a columnas. Después de cambiar `entity.ref(Position)`, llama a `spatial.update(entity)`. `F32` usa precisión `Float32Array` y `F64` usa precisión `Float64Array`. Los componentes normales creados con `component()` también son compatibles.

Ejemplo ejecutable: [spatial-search.ts](examples/spatial-search.ts).

## Comportamiento de las consultas

- La cuadrícula almacena centros de puntos 2D. El límite del radio se incluye.
- `queryRadius` devuelve un nuevo `Entity[]` propiedad del llamador. El orden no está definido y las consultas posteriores no reutilizan el array.
- `queryRadiusInto` limpia y rellena un array reutilizable con coincidencias exactas. `queryCandidatesInto` añade candidatos broadphase de las celdas que toca el cuadrado delimitador del radio. Puede haber candidatos fuera del círculo, así que el llamador debe comprobar la distancia exacta si la necesita. Ambos métodos aplican `allTags` y `exclude`, y devuelven el mismo array proporcionado. El contenido refleja las entidades resueltas durante la consulta y no se mantiene actualizado después. Reutilizar el array reemplaza su contenido anterior.
- `nearest(point, maxRadius)` devuelve la entidad viva más cercana dentro del radio o `undefined`. No se garantiza qué entidad gana en caso de empate.
- `allTags` usa los tags existentes de ForgeECS. La entidad debe tener todos los tags indicados.
- `exclude` omite una identidad exacta, incluidos world, epoch, id y generation.
- `maxCellsPerQuery` limita las celdas del rectángulo de búsqueda. El valor finito predeterminado es 16 384 como política de protección, no como garantía de rendimiento. Si se supera el límite, se lanza `RangeError` sin resultado parcial.
- Las coordenadas y el radio deben ser finitos. Se rechazan radios negativos y coordenadas de celda inseguras. Las posiciones negativas usan `Math.floor`.

No es un broadphase de física. No comprueba la intersección entre discos de entidades. Las consultas de candidatos usan celdas de centros de puntos y omiten la comprobación exacta de distancia al círculo.

## Ciclo de vida

Registra el componente de posición y los tags con `ecs.types` antes de `ecs.initialize()`. El paquete no registra tipos ni sistemas por la aplicación. Después de cambiar una posición, llama a `update`. Tras `ecs.reset()` o cargar un snapshot, llama a `clear()` y vuelve a indexar las entidades necesarias. El paquete no instala un hook oculto de reset/load.

Llama a `spatial.dispose()` antes de cerrar el mundo cuando el índice deje de ser necesario. La operación limpia las entradas. Las llamadas posteriores al índice lanzan `Error`.

## Coste y límites

Una consulta visita las celdas de su región y sus entradas. Una celda densa puede acercar el trabajo a un recorrido completo. Un radio grande puede cubrir muchas celdas y está limitado por `maxCellsPerQuery`. El paquete no promete un coste fijo por frame ni una capacidad fija.

## Desarrollo

```sh
pnpm --filter @forge-ecs/spatial typecheck
pnpm --filter @forge-ecs/spatial test
pnpm --filter @forge-ecs/spatial example
```
