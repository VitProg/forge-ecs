# Relaciones

[Guía completa](index.md) · API **0.5.0**

Las relaciones representan enlaces dirigidos entre entidades, por ejemplo una unidad que apunta a otra o un objeto asociado a un padre. Úsalas cuando la aplicación deba consultar los enlaces desde ambos extremos o recorrer un grafo, con una política explícita para borrar el destino.

```ts
const parent = relation(); // Single: el siguiente link sustituye el destino.
const targets = relation({ many: true, onTargetDelete: 'remove' });
const attachedTo = relation({ onTargetDelete: 'destroy-source' });
```

Antes de usar una relación, regístrala mediante `ecs.types.relation(...)`. `entity.link(def, target)` acepta una Entity o un EntityGID **del mundo actual**, comprueba que el destino siga vigente y devuelve la entity de origen.

`entity.targets(def)` devuelve un array readonly nuevo de gid. `entity.unlink(def, target)` elimina un vínculo concreto; sin target, los elimina todos y devuelve un boolean. `ecs.sources(def, target)` obtiene los orígenes mediante un índice inverso.

Al eliminar un destino con la política `remove`, se quitan las referencias entrantes; `destroy-source` elimina las entidades de origen dependientes. Si no quedan destinos, se limpia la presencia de la relación. Considera de antemano la semántica de las eliminaciones en cascada del juego. Todo cambio real de una arista invalida la caché de query, aunque la presencia de la relación no cambie. Repetir un link al mismo destino no tiene efecto.

## Operadores de consultas de grafo y BFS

```ts
// doc-check: graph-queries
import {
    all,
    createWorld,
    reachableFrom,
    relatedTo,
    relation,
    tag,
    withTarget,
} from '@forge-ecs/core';

const children = relation({ many: true });
const Active = tag();
const ecs = createWorld();

ecs.types.relation(children)
    .tag(Active);
ecs.initialize();

const [root, left, right, leaf] = ecs.newEntities(4);

if (!root || !left || !right || !leaf) {
    throw Error('Faltan entidades');
}

root.link(children, left)
    .link(children, right);
left.link(children, leaf);
right.link(children, leaf);
leaf.setTag(Active);

if (
    ecs.query(relatedTo(children, leaf))
        .count() !== 2
) {
    throw Error('Fuentes directas');
}

if (
    ecs.query(withTarget(children, all(Active)))
        .count() !== 2
) {
    throw Error('Filtro de destino');
}

if (
    ecs.query(reachableFrom(children, root))
        .count() !== 3
) {
    throw Error('Deduplicación transitiva');
}

const path = ecs.findPath(children, root, leaf);

if (path.length !== 3 || path[0] !== root || path[2] !== leaf) {
    throw Error('Ruta más corta');
}

leaf.link(children, root);

// El ciclo se permite y no provoca recursión infinita.
if (ecs.traverse(children, root).length !== 3 || !ecs.hasPath(children, root, root)) {
    throw Error('Ciclo');
}

ecs.dispose();
```

| Filtro de Query                        | Qué entities selecciona                              |
| -------------------------------------- | ---------------------------------------------------- |
| `relatedTo(Rel, target)`               | Tiene una arista saliente directa hacia target       |
| `relatedFrom(Rel, source)`             | Tiene una arista entrante directa desde source       |
| `reachableTo(Rel, target, options?)`   | Existe una ruta hasta target                         |
| `reachableFrom(Rel, source, options?)` | Es alcanzable desde source                           |
| `withTarget(Rel, ...filters)`          | Al menos un destino directo cumple todos los filtros |
| `withSource(Rel, ...filters)`          | Al menos un origen directo cumple todos los filtros  |

Los filtros de grafo pueden anidarse en `and`/`or`/`not` y dentro de los filtros de vecinos `withTarget`/`withSource`. Filtran, pero no proporcionan argumentos de datos al callback; añade un `all` raíz para obtenerlos. Las opciones de `Reachable` incluyen `maxDepth`, un número entero de aristas no negativo, e `includeStart`, que permite una ruta de longitud cero. Por defecto, la profundidad no está limitada; no pases explícitamente `Infinity` en lugar de omitir `maxDepth`.

Sin `includeStart`, la misma entity puede cumplir `Reachable` si existe un ciclo real no vacío o una self-edge. `relatedTo`/`relatedFrom` cuentan las self-relations directas. Un endpoint fijo se captura como gid: tras su `destroy`/`reset`/`load`, el filtro no empezará a apuntar a una entity nueva con el mismo ID. Hay que volver a crearlo con su nuevo gid. Los filtros `withTarget`/`withSource` sin endpoint se pueden reutilizar después de `load`.

| API de grafo de World                    | Resultado                                                                    |
| ---------------------------------------- | ---------------------------------------------------------------------------- |
| `traverse(Rel, start, options?)`         | Snapshot BFS de entities únicas, outgoing por defecto, sin incluir el inicio |
| `descendants(Rel, start, options?)`      | `traverse` por aristas salientes                                             |
| `ancestors(Rel, start, options?)`        | `traverse` por aristas entrantes                                             |
| `findPath(Rel, start, target, options?)` | Ruta BFS más corta con ambos endpoints, `[]` si no existe                    |
| `hasPath(Rel, start, target, options?)`  | Indica si existe una ruta                                                    |

`traverse`/`findPath` aceptan `direction="outgoing"`/`"incoming"`, `maxDepth` e `includeStart`. Las direcciones describen el sentido de `link`, no el nombre del descriptor. Para `children`, lo usual es parent→child; para `parent`, suele ser child→parent, así que los nombres `ancestors`/`descendants` dependen del modelo de aristas.

Por defecto, `traverse` no vuelve a incluir el inicio ni siquiera al atravesar un ciclo; `includeStart` lo añade una sola vez. `findPath(start, start)` busca por defecto un ciclo no vacío; `includeStart=true` permite `[start]`. Si hay varias rutas de la misma longitud, la más corta se elige según el orden de las aristas. BFS es iterativo, usa un conjunto visited y la profundidad no consume la pila de recursión. La API de recorrido rechaza endpoints stale/de otros mundos; un filtro de grafo con un gid stale del mismo mundo devuelve un resultado vacío.

Esto recorre un solo descriptor de relation y no es un lenguaje completo de consultas de grafos: no se incluyen consultas arbitrarias de patrones o rutas ponderadas, joins con predicados de datos de destinos ni clonación automática de subgrafos. En grafos grandes, ten en cuenta O(V+E), la memoria del conjunto visited y la reconstrucción tras cambiar aristas.

---

## Cardinalidad y limpieza

| Configuración del descriptor       | Contrato                                                                      |
| ---------------------------------- | ----------------------------------------------------------------------------- |
| `relation()`                       | Single relation: enlazar un destino nuevo sustituye el único destino anterior |
| `relation({ many: true })`         | Multi relation: conserva varios destinos únicos por origen                    |
| `onTargetDelete: 'remove'`         | Elimina la arista entrante al destruir el destino                             |
| `onTargetDelete: 'destroy-source'` | Elimina el origen cuando se destruye su destino                               |

`link` comprueba que source esté viva y que target pertenezca al mismo mundo. Pasar un target stale o de otro mundo produce un error. `targets` devuelve un array readonly nuevo de GID inmutables, así que modificar el array en el código consumidor no afecta a la relación. `sources` devuelve wrappers actuales. Repetir un link ya existente no hace nada. Al eliminar la última arista se quita la presencia de la relación y cambia el resultado de `all(rel)`.

| Método de World | Firma                                                           | Resultado                                       |
| --------------- | --------------------------------------------------------------- | ----------------------------------------------- |
| `ecs.sources`   | `ecs.sources(def, target): readonly Entity[]`                   | Sources vivas de aristas entrantes directas     |
| `ecs.traverse`  | `ecs.traverse(def, start, options?): readonly Entity[]`         | BFS, entidades únicas y sin inicio por defecto  |
| `ecs.findPath`  | `ecs.findPath(def, start, target, options?): readonly Entity[]` | Ruta más corta con endpoints o array vacío      |
| `ecs.hasPath`   | `ecs.hasPath(def, start, target, options?): boolean`            | Comprueba alcanzabilidad con las mismas options |

Las operaciones de grafo trabajan con un descriptor cada vez y `direction` fija el sentido de las aristas. La política de eliminación del destino forma parte del modelo de dominio: `destroy-source` puede provocar una eliminación en cascada y la limpieza del ciclo de vida de componentes del origen.

[← Componentes de registros múltiples](10-multi-components.md) · [Índice](index.md) · [Recursos y servicios →](12-resources.md)
