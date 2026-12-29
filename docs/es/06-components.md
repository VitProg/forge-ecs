# Componentes ordinarios

[Guía completa](index.md) · API **0.5.0**

Los componentes guardan datos propios de cada entidad que los sistemas leen o actualizan, como posición o salud. Mantén el comportamiento en los sistemas y usa componentes para describir los datos que necesitan. Un componente se define con una factory que crea datos independientes:

```ts
const Health = component(() => {
    return { current: 100, max: 100 };
});
// Antes de usarlo: ecs.types.component(Health).
const health = entity.add(Health);

health.current -= 10;
```

| Método de Entity  | Comportamiento                                                                                                 |
| ----------------- | -------------------------------------------------------------------------------------------------------------- |
| `add(def)`        | Si falta, ejecuta la factory y `onAdd`; devuelve los datos mutables. Si ya existe, devuelve el registro actual |
| `ensure(def)`     | Añade los valores por defecto solo si falta y devuelve Entity para encadenar llamadas                          |
| `set(def, value)` | Copia la entrada e instala o sustituye el componente; devuelve Entity                                          |
| `ref(def)`        | Devuelve los datos mutables del componente existente; si falta, lanza un error                                 |
| `read(def)`       | Devuelve los mismos datos con `Readonly` superficial en TypeScript                                             |
| `tryGet(def)`     | Devuelve los datos mutables o `undefined`                                                                      |
| `has(def)`        | Comprueba si hay un component, tag, Multi o relation registrado                                                |
| `delete(def)`     | Elimina el componente e indica si se eliminó                                                                   |

Para cambiar campos concretos, suele ser preferible `ref` a repetir `set`:

```ts
entity.ref(health).current = 80;
```

## Ejemplo independiente

```ts
// doc-check: data-components-basics
import { component, createWorld } from '@forge-ecs/core';

type Position = {
    x: number;
    y: number;
};

const Position = component<Position>(() => {
    return { x: 0, y: 0 };
});
const ecs = createWorld();

ecs.types.component(Position);
ecs.initialize();

const player = ecs.newEntity();
const position = player.add(Position);

position.x += 3;

if (player.read(Position).x !== 3) {
    throw Error('Component reference should update stored data');
}

player.set(Position, { x: 40, y: 80 });

if (player.tryGet(Position)?.y !== 80) {
    throw Error('set should replace component data');
}

player.delete(Position);
ecs.dispose();
```

La factory define un valor inicial independiente para cada añadido. El descriptor se registra en `ecs.types`, y la entidad proporciona acceso al valor. En las firmas siguientes se omiten los parámetros genéricos que se infieren del descriptor.

| Método         | Firma                                                 | Cuándo usarlo                                                              |
| -------------- | ----------------------------------------------------- | -------------------------------------------------------------------------- |
| `add`          | `entity.add(def): T`                                  | Obtener el valor existente o crear el valor por defecto y ejecutar `onAdd` |
| `ensure`       | `entity.ensure(def): Entity`                          | Garantizar que exista sin sustituir el valor actual                        |
| `set`          | `entity.set(def, value): Entity`                      | Sustituir el valor tras copiarlo y validarlo según el descriptor           |
| `ref` / `read` | `entity.ref(def): T`, `entity.read(def): Readonly<T>` | Obtener un valor existente; si falta, se produce un error                  |
| `tryGet`       | `entity.tryGet(def): T \| undefined`                  | Comprobar si existe y leerlo sin lanzar una excepción                      |
| `delete`       | `entity.delete(def): boolean`                         | Eliminarlo y ejecutar la limpieza del ciclo de vida                        |

`read` solo ofrece un `Readonly` superficial para TypeScript. No crea una copia inmutable ni congela objetos anidados. `set` copia la entrada mediante `clone` del descriptor o con una copia superficial, y guarda esa copia; sustituir después los campos del objeto de entrada no modifica el componente. Una referencia ordinaria obtenida antes de eliminar el componente sigue siendo un objeto JavaScript, pero deja de ser el valor almacenado.

`set` sustituye el ciclo de vida del componente: ejecuta `onDelete` del anterior y luego `onAdd` del nuevo, e invalida la caché de datos de queries. Es una operación estructural incluso si el conjunto de tipos no cambia. `set` está prohibido durante un recorrido estable, aunque el valor numérico que se escriba sea idéntico.

## Copia y datos anidados

Sin `clone`, `set` copia solo el nivel superior. Los objetos anidados se siguen compartiendo. Para controlar la copia, define `clone`:

```ts
const Inventory = component(
    () => {
        return { items: [] as number[] };
    },
    {
        clone: (value) => {
            return { items: [...value.items] };
        },
    },
);
```

`read` no aplica deep freeze. Se puede mutar un array anidado, y `Readonly<T>` protege el nivel superior solo durante la compilación. Una referencia JavaScript ordinaria guardada antes de `delete` no se convierte en un handle comprobado: el objeto sigue existiendo, pero ya no pertenece a ECS. No uses esas referencias después de `delete`, `set`, `reset` o `load`.

## Ciclo de vida

`onAdd` adquiere un recurso de runtime y `onDelete` lo libera. La factory, `clone` y `codec` preparan datos sin ownership nativo. `onDelete` debe tolerar un `onAdd` parcialmente ejecutado: si este último lanza un error, se inicia una limpieza de rollback.

Para componentes que poseen recursos, usa campos explícitos como `handle: handle | undefined` y un codec independiente que guarde solo datos lógicos. No serialices handles gráficos ni físicos.

## Varios componentes, batches y copia

Las parejas descriptor/valor conservan el tipo de cada componente:

Los descriptors union deben estrecharse antes de usarlos: el valor de uno de los tipos posibles no demuestra su correspondencia con el token runtime elegido.

```ts
// doc-check: batch-copy
import {
    all,
    component,
    createWorld,
    I32,
    multiComponent,
    numericComponent,
    tag,
} from '@forge-ecs/core';

const Position = component(() => {
    return { x: 0 };
});
const Score = numericComponent({ value: I32 });
const items = multiComponent(() => {
    return { id: 0 };
});
const Active = tag();
const ecs = createWorld();

ecs.types.component(Position)
    .component(Score)
    .multi(items)
    .tag(Active);
ecs.initialize();

const original = ecs.newEntity([Position, { x: 5 }], [Score, { value: 10 }]);

original.setMany([Position, { x: 7 }], [Score, { value: 20 }]);
original.multi(items)
    .add({ id: 42 });
original.setTag(Active);

const clone = original.clone();

clone.ref(Position).x = 99;

if (original.read(Position).x !== 7) {
    throw Error('La copia del componente debe ser independiente');
}

const destination = ecs.newEntity();

original.copyTo(destination, Position, Score);
destination.copyFrom(original.gid, items);

const batch = ecs.newEntities(3, (entity, index) => {
    entity.setMany([Position, { x: index }], [Score, { value: index }]);
});

ecs.query(all(Score))
    .where((entity) => {
        return entity.read(Score).value < 3;
    })
    .setTag(Active);

if (
    batch.some((entity) => {
        return !entity.has(Active);
    })
) {
    throw Error('Batch de consultas');
}

if (ecs.destroyEntities(batch) !== 3) {
    throw Error('Destrucción por lotes');
}

ecs.dispose();
```

| API                                                      | Resultado y contrato                                                                                                  |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `ecs.newEntity([P, value], [V, value])`                  | Crea una entity con varios componentes tipados                                                                        |
| `entity.setMany([P, value], ...)`                        | Prepara copias de todos los valores antes de la primera sustitución; devuelve la entidad                              |
| `entity.addMany(P, V)`                                   | Ejecuta `ensure` para varios tipos y no sustituye los valores existentes                                              |
| `entity.deleteMany(P, tag, Multi, relation)`             | Número de tipos únicos eliminados; si un hook falla, continúa limpiando los demás tipos                               |
| `entity.hasAll(P, V)` / `hasAny(P, V)`                   | Comprueba todos o al menos uno de los tipos registrados; `hasAll` vacío es true y `hasAny` vacío es false             |
| `ecs.newEntities(count, initializer?)`                   | Array de entities nuevas; el inicializador recibe entity/index                                                        |
| `ecs.getEntities()`                                      | Array independiente de todos los wrappers vivos                                                                       |
| `ecs.destroyEntities(iterable)`                          | Acepta Entity/gid únicos; omite referencias obsoletas del mismo mundo y rechaza las de otros mundos antes de eliminar |
| `ecs.destroyAllEntities()`                               | Elimina todas las entities y conserva systems/state/resources; no incrementa epoch como `reset`                       |
| `entity.clone(...types)` / `ecs.clone(source, ...types)` | Crea una entity nueva; sin lista, copia todos los tipos presentes                                                     |
| `entity.copyTo(target, ...types)`                        | Copia a Entity/gid y devuelve la Entity de destino                                                                    |
| `entity.copyFrom(source, ...types)`                      | Copia a la entity actual y devuelve `this`                                                                            |
| `ecs.copy(source, target, ...types)`                     | Fachada de World con argumentos Entity/gid                                                                            |
| `ecs.cloneEntities(iterable, ...types)`                  | Usa fuentes únicas tomadas de un snapshot inicial                                                                     |

`clone` y `copy` incluyen componentes, componentes numéricos, tags, Multi (incluso un contenedor vacío ya asociado) y relaciones salientes. En los valores se ejecuta `descriptor.clone` o una copia superficial; cada elemento Multi se clona una vez. No se copian las relaciones entrantes de otras entidades, resources, state ni receivers. Se conservan los tipos adicionales del destino; se omite un tipo solicitado que no exista en la fuente. Copiar una entity a sí misma no produce cambios.

**Esto copia una entity, no clona en profundidad el grafo.** Se conservan los destinos de los vínculos, incluida una referencia de la fuente a sí misma: la copia seguirá apuntando a la fuente original. Para obtener un árbol independiente, hace falta un remapeo de dominio en dos fases. No copies superficialmente handles nativos owned: el hook de clone prepara datos lógicos y `onAdd` adquiere un recurso independiente.

Si falla `clone` o `newEntity` con valores, se elimina la entity nueva. `newEntities` y `cloneEntities` liberan las entities creadas por el batch si después ocurre un error. No se revierten los cambios colaterales que los hooks del usuario hayan hecho en otras entities.

`setMany` y `copyTo` validan y separan los datos antes de la primera sustitución. Durante los hooks de clone se prohíben las llamadas estructurales. No es una transacción de aplicación: si `onAdd` falla tras eliminar el componente anterior del destino, este puede quedarse sin él. Un registro numérico inválido durante la preparación global no altera los componentes existentes.

`destroyEntities` intenta limpiar todas las entities elegidas y agrupa los errores. El número devuelto incluye las entities seleccionadas eliminadas por cascada desde otros destinos seleccionados, pero no las entities ajenas al conjunto inicial que se eliminen en cascada. Todas las API batch mutables están prohibidas dentro de recorridos `stable`/`columns`, incluso si la operación está vacía.

---

[← Mundo y ciclo de vida de entidades](05-world-and-entities.md) · [Índice](index.md) · [Componentes numéricos →](07-numeric-components.md)
