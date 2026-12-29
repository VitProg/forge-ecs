# Reglas ESLint para ForgeECS

[← Guía de usuario](index.md)

Las comprobaciones estáticas pueden detectar algunos errores de ForgeECS antes de ejecutar el programa. `eslint-plugin-forge-ecs` está dirigido a ESLint 10 con flat config y analiza la sintaxis de JavaScript y TypeScript. Complementa a TypeScript y a las protecciones runtime de ForgeECS. No sustituye a ninguno de los dos.

## Disponibilidad y configuración

El paquete del plugin todavía no está publicado en npm. La dependencia `eslint-plugin-forge-ecs` no se podrá instalar hasta su primera publicación. En este repositorio, importa el plugin local desde el `eslint.config.mjs` de la raíz:

```sh
pnpm add -D eslint@^10 typescript-eslint
```

```js
import tseslint from 'typescript-eslint';
import forgeEcs from './packages/eslint-plugin/index.mjs';

export default [
    {
        files: ['**/*.{ts,tsx}'],
        languageOptions: {
            parser: tseslint.parser,
        },
    },
    forgeEcs.configs.recommended,
];
```

Cuando se publique el plugin, instálalo con `pnpm add -D eslint eslint-plugin-forge-ecs` y cambia el import por `import forgeEcs from 'eslint-plugin-forge-ecs';`. JavaScript puede usar el parser predeterminado de ESLint. Para TypeScript, configura `typescript-eslint` como parser, como en el ejemplo.

Por ahora, `recommended` y `strict` activan las mismas cuatro reglas como error. El preset no desactiva las protecciones runtime de ForgeECS.

## Reglas

### `forge-ecs/descriptor-name`

Los nombres de variables que representan descriptores de componentes y tags deben usar PascalCase para distinguirlos en consultas y código de entidades. La regla comprueba llamadas a `component`, `numericComponent` y `tag` importadas desde `forge-ecs`, también con alias o imports de namespace. Comprueba el identificador de la variable, no la cadena opcional `name` del descriptor ni los campos de los datos del componente.

```ts
import { component, tag } from 'forge-ecs';

const Position = component(
    () => {
        return { x: 0, y: 0 };
    },
    { name: 'position' },
);
const Selected = tag({ name: 'selected' });

// Se informa porque la variable del descriptor está en minúscula.
// eslint-disable-next-line forge-ecs/descriptor-name
const velocity = component(() => {
    return { x: 0, y: 0 };
});
```

### `forge-ecs/no-structural-mutation-in-stable-query`

El callback de una consulta estable protege el recorrido activo frente a cambios estructurales. La regla informa de operaciones estructurales reconocidas sobre la entidad del callback o un world identificado. Entre ellas están `destroy`, `delete`, `set`, `add`, `newEntity` y métodos relacionados de batch, copia y relaciones. Se permite modificar campos de un componente.

```ts
import { all, component, createWorld } from 'forge-ecs';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const ecs = createWorld();
const query = ecs.query(all(Position));

query.forEachStable((entity) => {
    entity.ref(Position).x += 1; // Permitido. Cambia datos del componente.
    entity.destroy(); // Se informa. Cambia la estructura del world.
});
```

Se permite una consulta interna de solo lectura. La operación estructural sobre la entidad interna sí se informa mientras siga activo un callback estable exterior.

```ts
query.forEachStable(() => {
    query.forEach((other) => {
        other.read(Position).x; // Permitido.
        other.destroy(); // Se informa.
    });
});
```

### `forge-ecs/no-world-reset-in-query`

Reiniciar, cargar o liberar un world reconocido dentro de un callback de consulta puede invalidar el recorrido activo. Ejecuta esa operación cuando termine el callback.

```ts
query.forEach((entity) => {
    console.log(entity.id);
    ecs.reset(); // Se informa.
});

// Reiniciar después de terminar el recorrido.
ecs.reset();
```

### `forge-ecs/no-async-query-callback`

La iteración de consultas ForgeECS es síncrona. No espera la promesa que devuelve un callback `async`, así que el trabajo posterior a `await` puede continuar cuando el recorrido ya terminó.

```ts
query.forEach(async (entity) => {
    await saveEntity(entity); // Se informa: la query no espera este callback.
});
```

Recoge durante el recorrido los valores que necesita el trabajo asíncrono y procésalos después de que termine la consulta.

```ts
const entityIds: number[] = [];

query.forEach((entity) => {
    entityIds.push(entity.id);
});

await Promise.all(
    entityIds.map((id) => {
        return saveEntity(id);
    }),
);
```

## Límites del análisis

El plugin comprueba sintaxis, imports y contexto de callbacks. No hace un análisis completo del flujo de tipos ni de efectos. Reconoce llamadas directas a `createWorld()`, parámetros anotados con el tipo ForgeECS `World` importado y alias sencillos de world/query en el ámbito del módulo. El callback debe ser una arrow function o una función directa en un receptor de consulta reconocido.

No se informa de un `set()` o `delete()` de un objeto local solo porque el nombre del método coincida con una operación ForgeECS. Las comprobaciones estructurales se centran en receptores de world reconocidos y parámetros de entidad de callbacks. Aun así, pueden pasar inadvertidas mutaciones indirectas dentro de helpers, callbacks reenviados a otras funciones, campos de clase o alias anidados. La regla no corrige nombres automáticamente ni demuestra que las vistas de una query no escapen. Mantén activas las protecciones runtime y úsalas como última garantía del recorrido.
