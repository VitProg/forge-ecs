# Instalación e inicio

[Guía completa](index.md) · API **0.4.0**

ForgeECS es el paquete ESM `@forge-ecs/core` con declaraciones de TypeScript. Funciona en Node.js y en aplicaciones de navegador que usan un bundler. El paquete no crea una ventana, un renderer ni un ciclo de juego.

## Instalar en una aplicación

Instala el paquete principal:

```sh
pnpm add @forge-ecs/core
```

```sh
npm install @forge-ecs/core
```

Importa la API desde `@forge-ecs/core`. En Node.js, configura `module` y `moduleResolution` como `NodeNext`. En el navegador, usa el empaquetador ESM de la aplicación. No hay una entrada CommonJS.

## Configuración de TypeScript en la aplicación

```json
{
    "compilerOptions": {
        "target": "ES2022",
        "module": "NodeNext",
        "moduleResolution": "NodeNext",
        "strict": true,
        "noUncheckedIndexedAccess": true,
        "exactOptionalPropertyTypes": true
    }
}
```

Esta configuración conserva las comprobaciones de la forma de los componentes y de los registros que podrían faltar. Para otro entorno, elige `module` y `moduleResolution` según las reglas de su bundler; los tipos de la API no cambian.

## Entorno de ejecución

El paquete admite Node.js 22 y versiones posteriores. Para el navegador, usa un bundler ESM. Consulta el [capítulo sobre descriptors](04-descriptors-and-types.md) para obtener más información sobre componentes y tipos inferidos.

---

[← Conceptos básicos](01-concepts.md) · [Índice](index.md) · [Primer ejemplo funcional →](03-quick-start.md)
