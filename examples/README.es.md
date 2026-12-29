# Ejemplos ejecutables

Son pequeños programas TypeScript que muestran la API pública de ForgeECS. Cada archivo se ejecuta por separado y comprueba su resultado principal y algunos contratos de seguridad.

Para ejecutar todos los ejemplos desde la raíz del repositorio:

```sh
pnpm examples
```

El comando compila el proyecto y ejecuta automáticamente cada archivo compilado `examples/*.ts` en un proceso Node.js independiente. Se requiere Node.js 22 o posterior y las dependencias instaladas del repositorio. Los ejemplos importan el código fuente local y pueden ejecutarse antes de la primera publicación en npm.

Para consultar la descripción de cada programa, las API que cubre, sus comprobaciones y el enlace al código, ve al [catálogo de ejemplos ejecutables](../docs/es/examples.md).

## Programas

| Archivo               | Enfoque                                                                          |
| --------------------- | -------------------------------------------------------------------------------- |
| `basics.ts`           | Mundo, entidades tipadas, GID, reutilización de slots y referencias obsoletas    |
| `components-tags.ts`  | Componentes objeto y numéricos, tags y búsquedas opcionales                      |
| `queries.ts`          | Filtros, `where`, métodos terminales, callbacks, iteradores y stable guards      |
| `numeric-columns.ts`  | Vistas numéricas, columnas TypedArray y rechazo de escrituras inválidas          |
| `batch-copy.ts`       | `setMany`, copia, clonación y operaciones batch de consultas                     |
| `multi.ts`            | Registros repetidos, modos de eliminación, límites y limpieza                    |
| `movement.ts`         | Una actualización mínima de componentes desde un sistema                         |
| `relations-graphs.ts` | Relaciones múltiples, consultas inversas, alcance, rutas y limpieza de objetivos |
| `resources.ts`        | Ciclo de vida de recursos propios, alias prestados, eliminación y reset          |
| `events.ts`           | Cursores de receptores independientes y suscripciones tardías                    |
| `systems.ts`          | Ciclo de vida, etapas controladas por el host, orden y frecuencia limitada       |
| `features.ts`         | Bootstrap de features y preparación de sistemas de una sola ejecución            |
| `detailed-state.ts`   | Cambios de colección separados y eventos tipados                                 |
| `state-events.ts`     | Estado tipado, máscaras dirty, cambios por eventos y receptores                  |
| `destruction.ts`      | Datos Multi, relaciones, recarga de snapshots y limpieza de recursos             |
| `snapshots.ts`        | Esquemas estables, codecs GID y validación de carga segura                       |
| `contracts.ts`        | Errores esperados de componente ausente, lectura anidada y guard estructural     |

Son guías ejecutables, no pruebas exhaustivas ni mediciones de rendimiento. No incluyen renderizado, física ni adaptadores para aplicaciones anfitrionas. Los demás contratos se describen en `docs/es/` y se verifican en la suite de pruebas.
