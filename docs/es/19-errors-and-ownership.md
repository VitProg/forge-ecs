# Errores, ownership y liberación

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

[Guía completa](index.md) · API **0.4.0**

El modelo principal es síncrono: las excepciones llegan al host que hizo la llamada. Los guards de Query/etapa se liberan en `finally`. Los valores del juego que ya cambiaron no se revierten automáticamente.

Durante la limpieza, un error en un recurso no debería impedir que se intente liberar los demás: la biblioteca agrupa los fallos en `AggregateError`. No llames recursivamente a `destroy`/`reset`/`load`/`dispose` del mundo desde hooks de limpieza. En `onDelete`, basta con liberar el handle que pertenezca al registro.

Orden de `World.dispose`: sistemas → registry de features → state → reset de entities/events → resto de recursos → EventBus → liberación de stores/caches. Ten en cuenta este orden al cerrar adaptadores que dependen unos de otros. Volver a llamar a `dispose` no vuelve a liberar recursos.

La factory, `clone` y `codec` no deben adquirir ownership nativo por adelantado. Si `onAdd` crea parcialmente un recurso y falla, se llama a `onDelete` para rollback. Haz que la limpieza tolere campos creados solo en parte, pero no cuentes con una segunda llamada tras una eliminación ya completada.

## Límites de responsabilidad

| Situación                                          | Comportamiento de ForgeECS                                       | Responsabilidad de la aplicación                                          |
| -------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------- |
| El callback de query lanza un error                | El recorrido termina y se libera el guard                        | Decidir si se continúa el frame; los valores ya cambiados no se revierten |
| `onAdd` falla tras crear parte de un recurso       | Se intenta limpiar el registro fallido                           | `onDelete` debe admitir un estado parcialmente inicializado               |
| Una limpieza lanza un error                        | Se intenta el resto de las limpiezas y se agregan los errores    | Registrar la causa y no repetir a ciegas todo el teardown                 |
| Se necesita save/load desde un callback de sistema | La llamada se rechaza por insegura                               | Posponerla hasta un punto externo entre etapas                            |
| El dispatch de state no termina                    | Los cambios incompletos se restauran según el contrato del batch | El batch detallado del usuario debe poder restaurarse                     |

## La limpieza continúa después de un error

```ts
// doc-check: core-cleanup-errors
import { createWorld, resource } from 'forge-ecs';

const closed: string[] = [];
const first = resource<{ label: string }>({
    onDelete(value) {
        closed.push(value.label);

        throw new Error('Fallo del primer recurso');
    },
});
const second = resource<{ label: string }>({
    onDelete(value) {
        closed.push(value.label);
    },
});
const ecs = createWorld();

ecs.setResource(first, { label: 'first' });
ecs.setResource(second, { label: 'second' });
ecs.initialize();

let failed = false;

try {
    ecs.dispose();
} catch (error) {
    if (!(error instanceof AggregateError)) {
        throw error;
    }

    failed = true;
}

if (!failed || closed.join(',') !== 'first,second') {
    throw new Error('La limpieza de los demás recursos debe continuar');
}

ecs.dispose();

if (closed.length !== 2) {
    throw new Error('No debe liberarse dos veces');
}
```

El ejemplo simula deliberadamente un fallo al liberar. Volver a llamar a `dispose` es seguro, pero no vuelve a intentar la acción externa que falló. Si un adaptador necesita reintentar el cierre de red o la escritura en disco, esa política pertenece al host.

## Safe point

Mantén `save`, `load`, `reset` y `dispose` fuera de query, hooks de ciclo de vida, lectura de receivers y ejecución de sistemas. Un host puede terminar primero `ecs.update`, procesar la solicitud de guardado y comenzar después la siguiente etapa. Para comunicar la intención, usa un evento o un flag de la aplicación, no un `load` anidado dentro del handler de colisión.

---

[← Guardar y cargar](18-snapshots.md) · [Índice](index.md) · [Almacenamiento y memoria →](20-storage-and-performance.md)
