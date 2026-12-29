# Mundo y ciclo de vida de las entidades

[Guía completa](index.md) · API **0.5.0**

Un World es dueño de sus entidades y define el ciclo de vida de sus IDs. Usa `EntityGID` para una orden diferida, una relación o una referencia que pueda seguir existiendo después de la operación actual. Este capítulo explica cómo el reset, la carga, la destrucción y la reutilización de slots afectan a esa identidad.

```ts
const ecs = createWorld();

// Equivale a crear new World().
ecs.initialize();

const entity = ecs.newEntity();
const gid = entity.gid;
const same = ecs.resolve(gid);

// Entity | undefined.
entity.destroy();
console.log(ecs.isAlive(gid)); // false.
ecs.dispose();
```

`Entity.id` es el índice de un slot. Después de `destroy`, ese slot puede reutilizarse. Para conservar una referencia durante más tiempo, guarda un `EntityGID`, no el número de `id` sin más.

`gid` contiene `world: symbol`, `epoch`, `id` y `generation`. La identidad del mundo impide usar la referencia en otro mundo; `generation` evita confundir la entidad eliminada con un objeto nuevo que ocupe el mismo ID; `epoch` invalida las referencias anteriores a `reset` o `load`. `gid` se crea de forma diferida, queda congelado y no cambia cuando cambia el slot.

| API                              | Resultado y uso                                                                                    |
| -------------------------------- | -------------------------------------------------------------------------------------------------- |
| `ecs.newEntity()`                | Crea una Entity nueva                                                                              |
| `ecs.entityCount`                | Número de entidades vivas; recorre los slots, no conviene usarlo sin necesidad en un bucle crítico |
| `entity.id / generation / epoch` | Identificadores del ciclo de vida actual, de solo lectura                                          |
| `entity.gid`                     | Referencia externa inmutable                                                                       |
| `entity.isAlive`                 | Indica si sigue vivo este wrapper concreto                                                         |
| `entity.belongsTo(ecs)`          | Comprueba si pertenece a la instancia del mundo                                                    |
| `ecs.isAlive(gid)`               | Comprueba la referencia completa                                                                   |
| `ecs.resolve(gid)`               | Devuelve la Entity viva o `undefined`                                                              |
| `entity.destroy()`               | Elimina datos y relaciones e invalida el wrapper                                                   |
| `ecs.reset()`                    | Limpia entidades y eventos, conservando sistemas, recursos y state                                 |
| `ecs.dispose()`                  | Cierra todo el mundo; se puede cerrar de nuevo sin efectos                                         |

Destruir una entidad obsoleta de su propio mundo no eliminará otra entidad nueva que reutilice el mismo ID. El acceso a los datos de la entidad anterior falla. No crees wrappers ni gid manualmente, aunque se hayan exportado constructores o métodos de servicio.

`reset` no equivale a «reiniciar todo el juego»: conserva los valores de state y los recursos owned. Puedes crear una partida nueva en otro World o restablecer explícitamente los datos de dominio.

## Ejemplo completo mínimo

```ts
// doc-check: data-world-lifetimes
import { createWorld } from '@forge-ecs/core';

const ecs = createWorld();

ecs.initialize();

const entity = ecs.newEntity();
const gid = entity.gid;

if (ecs.resolve(gid) !== entity || !entity.isAlive) {
    throw Error('La entidad nueva debe resolverse en su mundo');
}

entity.destroy();

if (ecs.resolve(gid) !== undefined || entity.isAlive) {
    throw Error('El ciclo de vida destruido debe quedar obsoleto');
}

ecs.dispose();
```

`createWorld()` devuelve un mundo todavía sin inicializar. `initialize()` lo habilita para trabajar. Registra los descriptores antes de inicializar y crea las entidades después. No uses `id` como identificador duradero: solo es una dirección de slot. Para transmitir o almacenar una referencia, usa `gid` y resuélvelo con el `ecs` de origen antes de aplicarlo.

| Operación            | Firma                                                     | Semántica                                                                             |
| -------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Crear                | `ecs.newEntity(...entries): Entity`                       | Crea un slot y establece las entradas typed component si se proporcionan              |
| Crear en lote        | `ecs.newEntities(count, initializer?): readonly Entity[]` | El inicializador recibe `(entity, index)`; si falla, se limpian las entidades creadas |
| Resolver referencia  | `ecs.resolve(gid): Entity \| undefined`                   | Devuelve el wrapper actual solo si coincide un ciclo de vida vivo                     |
| Comprobar referencia | `ecs.isAlive(gid): boolean`                               | Comprueba world, epoch, id y generation                                               |
| Destruir             | `entity.destroy(): void`                                  | Elimina componentes, Multi y relaciones salientes, y luego invalida el wrapper        |
| Limpiar el mundo     | `ecs.reset(): void`                                       | Elimina entidades y limpia eventos, además de incrementar epoch                       |
| Cerrar el mundo      | `ecs.dispose(): void`                                     | Libera datos y recursos; después quedan prohibidas las operaciones del mundo          |

`Entity` es un wrapper de un solo ciclo de vida. `entity.isAlive` se refiere a ese wrapper, no a si el mismo slot numérico está ocupado ahora. El `gid` guardado se puede comprobar de forma segura tras la eliminación, mientras que los accesos a datos mediante el wrapper obsoleto lanzan un error. No construyas `Entity` ni `EntityGID` manualmente.

---

[← Descriptors y tipado](04-descriptors-and-types.md) · [Índice](index.md) · [Componentes ordinarios →](06-components.md)
