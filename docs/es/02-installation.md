# Instalación e inicio

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

[Guía completa](index.md) · API **0.4.0**

ForgeECS es un paquete ESM llamado `forge-ecs` con declaraciones de TypeScript. Funciona en Node.js y en aplicaciones de navegador que usan un bundler. El paquete no crea una ventana, un renderer ni un ciclo de juego.

## Instalar en una aplicación

Después de la primera publicación del paquete, instálalo desde npm:

```powershell
pnpm add forge-ecs
```

```powershell
npm install forge-ecs
```

Si el paquete aún no está publicado o necesitas un checkout local, compila el paquete y crea un archivo tarball:

```powershell
pnpm install --frozen-lockfile
pnpm build
pnpm pack
```

Instala el archivo generado e indica su ruta real:

```powershell
pnpm add ./forge-ecs-0.4.0.tgz
```

En la aplicación, importa desde `forge-ecs`. Para Node.js, configura `module` y `moduleResolution` de acuerdo con NodeNext. En el navegador, utiliza un bundler ESM. No se ofrece un entry point CommonJS.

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
