# @forge-ecs/eslint-plugin

[Historial de cambios](CHANGELOG.es.md)

Reglas de ESLint para proyectos que usan [ForgeECS](https://github.com/VitProg/forge-ecs). El plugin está dirigido a ESLint 10 con flat config y admite sintaxis JavaScript y TypeScript mediante la interfaz de parser de ESLint.

## Instalación

```sh
pnpm add -D eslint @forge-ecs/eslint-plugin
```

Para TypeScript, configura `typescript-eslint` como parser en tu flat config. El plugin no sustituye al parser ni al comprobador de tipos.

## Flat config

```js
import forgeEcs from '@forge-ecs/eslint-plugin';

export default [forgeEcs.configs.recommended];
```

El preset `recommended` activa cuatro reglas como error. `strict` contiene actualmente las mismas reglas.

- `descriptor-name` exige nombres de variables PascalCase para descriptores creados con `component`, `numericComponent` y `tag` importados desde `@forge-ecs/core`. Admite imports con alias e imports de namespace.
- `no-structural-mutation-in-stable-query` detecta operaciones estructurales conocidas sobre la entidad del callback o un mundo reconocido dentro de callbacks `forEachStable*`. Se permite modificar campos de componentes.
- `no-world-reset-in-query` detecta `reset`, `load` y `dispose` del mundo dentro de callbacks de query reconocidos.
- `no-async-query-callback` detecta callbacks `async` pasados a métodos síncronos de iteración de query.

## Límites

El plugin analiza sintaxis e imports, sin un análisis completo del flujo de tipos. Reconoce llamadas directas a `createWorld()`, parámetros anotados con el tipo ForgeECS `World` importado y alias sencillos de mundo/query declarados en el ámbito del módulo. No demuestra que helpers arbitrarios, callbacks reenviados, campos de clase o alias de ámbitos anidados se refieran a un mundo o entidad ForgeECS. Las mutaciones indirectas pueden escapar al análisis, por lo que la protección runtime de queries estables sigue siendo la salvaguarda definitiva. No intenta probar que las vistas prestadas de una query nunca escapen.
