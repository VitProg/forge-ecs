# Recursos y dependencias

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

[Guía completa](index.md) · API **0.4.0**

Un recurso pertenece al mundo entero, no a una entity:

```ts
// doc-check: resources
import { createWorld, resource } from 'forge-ecs';

interface ClockData {
    elapsed: number;
}

const clock = resource<ClockData>();
const ecs = createWorld();

ecs.setResource(clock, { elapsed: 0 });
ecs.initialize();
ecs.getResource(clock).elapsed += 0.5;

if (ecs.tryGetResource(clock)?.elapsed !== 0.5) {
    throw Error('recurso');
}

ecs.deleteResource(clock);
ecs.dispose();
```

`setResource(def, value, owned = true)` guarda **la instancia recibida**, no una copia superficial. Un recurso owned ejecuta `onAdd`/`onDelete`; si es borrowed (`owned=false`), la biblioteca no lo libera ni lo guarda como owned.

`getResource` lanza un error si no existe; `tryGetResource` devuelve `undefined`. `deleteResource` indica si se eliminó. Al sustituir un recurso, se libera el anterior. Volver a establecer la misma instancia con el mismo valor de `owned` no ejecuta un teardown innecesario.

`state.resource` es un alias borrowed de la instancia de state existente; no lo sustituyas manualmente. Registrar `types.resource` es declarativo; `setResource` realiza el almacenamiento efectivo. Del mismo modo, no hace falta registrar antes un evento en `types.event` para poder enviarlo.

---

## Ownership y operaciones

Un descriptor Resource es una clave tipada. El valor no se clona: `setResource` guarda la instancia recibida, de modo que la referencia externa y `getResource` apuntan al mismo objeto. Usa un recurso owned si el mundo es responsable de su ciclo de vida. La variante borrowed sirve para un valor que pertenece a otra parte y que el mundo no debe liberar.

| Método               | Firma                                            | Contrato                                                                  |
| -------------------- | ------------------------------------------------ | ------------------------------------------------------------------------- |
| `ecs.setResource`    | `setResource<T>(def, value, owned = true): void` | Instala esa instancia exacta y ejecuta el ciclo de vida si cambia a owned |
| `ecs.getResource`    | `getResource<T>(def): T`                         | Devuelve el valor o lanza si no existe                                    |
| `ecs.tryGetResource` | `tryGetResource<T>(def): T \| undefined`         | Devuelve el valor o `undefined`                                           |
| `ecs.deleteResource` | `deleteResource<T>(def): boolean`                | Elimina la clave y libera la instancia owned                              |

Al sustituir un recurso, la instancia owned anterior recibe `onDelete` y la nueva, `onAdd`. Volver a establecer la misma instancia con el mismo flag `owned` no realiza teardown/reacquire. Cambiar el modo owned para la misma instancia cambia quién es responsable de la limpieza. `reset()` conserva recursos, mientras que `dispose()` libera los owned y cierra el mundo. Por eso, un servicio del mundo suele crearse antes de `initialize`, instalarse explícitamente y eliminarse al terminar el ciclo de vida de la aplicación.

[← Relaciones](11-relations-and-graphs.md) · [Índice](index.md) · [Eventos →](13-events.md)
