# Descriptors y tipado

[Guía completa](index.md) · API **0.5.0**

Los descriptors son claves estables para registrar cada tipo de datos y conservar su forma de TypeScript. Declara cada uno a nivel de módulo para que todos los sistemas usen la misma identidad en runtime. Un descriptor es un objeto único que contiene a la vez identidad en runtime y el tipo de datos de TypeScript:

```ts
const Position = component(() => {
    return { x: 0, y: 0 };
});
const Enemy = tag();
```

Dos llamadas a `component`, aunque definan campos y nombres iguales, crean **tipos de componente distintos** para ECS. Declara los descriptors una vez a nivel de módulo e impórtalos en los sistemas. No crees `component(...)` dentro de `update`.

El acceso se hace mediante `position`, no mediante la cadena `"position"`. El `name` opcional sirve para depuración y `stableId` para el esquema JSON de guardado. Las propiedades internas `key: symbol` y `runtimeId` no son IDs de usuario ni formatos de guardado.

```ts
const Position = component(
    () => {
        return { x: 0, y: 0 };
    },
    {
        name: 'position',
        stableId: 'game.position.v1',
    },
);
```

Se infieren los tipos de la factory, los parámetros de `set`, `ref`, eventos, recursos, state y argumentos de callback de Query. `NoInfer` y un token invariante impiden que un valor incorrecto amplíe el tipo.

```ts
entity.set(position, { x: 1, y: 2 });
// entity.set(position, { x: "1", y: 2 }); // Error de TypeScript.
// entity.ref(position).speed = 5;           // Campo desconocido.
```

TypeScript no demuestra que un componente exista ni que una entidad siga vigente con el paso del tiempo. Eso lo comprueba el runtime. El tipo `number` tampoco garantiza que el valor sea entero ni que esté dentro del rango de I32: lo verifica la API numérica checked.

Todos los value-descriptors admiten `name`, `stableId`, `clone`, `onAdd`, `onDelete` y `codec`, según su contrato. En los eventos, el ownership es distinto al de los componentes: `clone` se aplica al enviar y no se invocan hooks del ciclo de vida de componentes.

## Tres identificadores distintos

| Valor         | Uso                                              | ¿Puede usarse como formato de guardado? |
| ------------- | ------------------------------------------------ | --------------------------------------- |
| El descriptor | Acceso a datos y tipo de TypeScript asociado     | No, es un objeto de runtime             |
| `name`        | Etiqueta legible para diagnóstico                | No, se permiten nombres repetidos       |
| `stableId`    | Clave del esquema registrado en un snapshot JSON | Sí, la define y mantiene la aplicación  |

El `runtimeId` interno facilita las tablas rápidas de la implementación. Depende de cuándo se creen los descriptors durante el proceso y no sustituye a `stableId`. El ID de entidad y `entity.gid` tampoco son identificadores de esquema.

## Tener los mismos campos no unifica los descriptors

```ts
// doc-check: core-descriptor-identity
import { component, createWorld } from '@forge-ecs/core';

const Position = component(
    () => {
        return { x: 0 };
    },
    { name: 'position' },
);
const AnotherPosition = component(
    () => {
        return { x: 0 };
    },
    { name: 'position' },
);
const ecs = createWorld();

ecs.types.component(Position)
    .component(AnotherPosition);
ecs.initialize();

const entity = ecs.newEntity()
    .set(Position, { x: 10 });

if (!entity.has(Position) || entity.has(AnotherPosition)) {
    throw new Error('Los descriptors deben ser independientes');
}

ecs.dispose();
```

Un error frecuente es llamar a la factory de un descriptor dentro de una función que se ejecuta en cada frame. En vez de acceder al componente anterior, se crea una clave nueva cada vez. Declara el descriptor una sola vez y expórtalo desde el módulo de esquemas.

## Qué comprueba el compilador y qué comprueba el runtime

El compilador relaciona cada descriptor con la forma de los datos, los argumentos tuple de una query y el payload de un evento. Por ejemplo, `set(position, value)` no debe inferir un tipo más amplio para `position` a partir de un `value` incorrecto.

El runtime comprueba que la entidad siga vigente y pertenezca al mundo, que exista el componente, los structural guards y el rango de los valores numéricos checked. Una conversión `as` no realiza esas comprobaciones ni vuelve segura una referencia obsoleta. Las vistas readonly de objetos ordinarios son superficiales: por sí solas no vuelven inmutable una colección anidada.

---

[← Primer ejemplo funcional](03-quick-start.md) · [Índice](index.md) · [Mundo y ciclo de vida de entidades →](05-world-and-entities.md)
