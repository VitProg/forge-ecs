# Contribuir

## Requisitos

- Node.js 22 o posterior
- pnpm 12.31.0, disponible mediante `corepack pnpm`
- TypeScript 7.1.2, instalado con las dependencias del proyecto

## Comprobaciones

Ejecuta los comandos desde la raíz del repositorio.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm test
pnpm docs:check
pnpm docs:links
pnpm lint
pnpm format:check
```

`build` genera el código ESM y las declaraciones en `dist`. `typecheck` comprueba el código fuente, las declaraciones y los tipos disponibles para consumidores. `test` ejecuta la suite unitaria. `docs:check` valida y ejecuta los ejemplos de la guía. `docs:links` comprueba los enlaces Markdown y sus anclas locales. `lint` comprueba el código fuente y los ejemplos, mientras que `format:check` verifica el formato sin modificar archivos.

Los comandos de benchmark son independientes de las comprobaciones habituales. Consulta la [guía de benchmarks](bench/optimization/README.es.md) para los flujos opcionales de Node, Chromium y C#.
