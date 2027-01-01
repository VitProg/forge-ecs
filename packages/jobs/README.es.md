# @forge-ecs/jobs

[English](https://forge-ecs.vikbite.eu/jobs) · [Русский](https://forge-ecs.vikbite.eu/ru/jobs) · [Español](https://forge-ecs.vikbite.eu/es/jobs)

## Cola de encargos

Jobs registra encargos de una simulación o servicio e impide que dos trabajadores reclamen el mismo encargo. Cada trabajador puede mantener una asignación por cola. La aplicación elige encargos y trabajadores, prioridades, ejecución, recursos y persistencia. La cola es síncrona y se guarda en memoria.

## Cuándo usarlo

Usa Jobs para asignaciones explícitas y reintentos. La exportación principal sirve para aplicaciones sin interfaz o sin ECS. El adaptador ECS libera asignaciones al eliminar entidades. Para decidir acciones, rutas o reservas, usa la lógica de la aplicación, [GOAP](https://forge-ecs.vikbite.eu/es/goap) e [Inventory](https://forge-ecs.vikbite.eu/es/inventory).

## Instalación

Se requiere Node.js 22 o posterior. El paquete principal basta para la cola. Para el adaptador ECS instala también Core como dependencia peer opcional.

```sh
npm install @forge-ecs/jobs
npm install @forge-ecs/jobs @forge-ecs/core
```

## Ciclo de vida

Un encargo empieza en `queued`. `claim` lo pasa a `claimed` y devuelve un token. `complete` lo pasa a `completed`; `cancel` lo pasa a `cancelled` o a `queued` cuando `requeue` es verdadero. `discard` cancela un encargo en espera. El historial conserva registros cerrados hasta su límite.

## Ejemplo sin ECS

```ts
import { Jobs } from '@forge-ecs/jobs';

const jobs = new Jobs<{ part: string }, string>();
const repair = jobs.enqueue({ part: 'antenna' });
const first = jobs.claim(repair, 'drone-a');

if (first) {
    jobs.cancel(first, true);
}

const replacement = jobs.claim(repair, 'drone-b');

if (replacement) {
    jobs.complete(replacement);
}

console.log(jobs.status(repair));
```

## API de la cola

| API                                        | Comportamiento                                                                                                                                                                 |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `new Jobs<T, WorkerId>(options?)`          | Crea una cola independiente. `T` es el tipo de datos y `WorkerId` es `number` por defecto, con soporte para `number \| string`. Un `historyLimit` inválido lanza `RangeError`. |
| `enqueue(data): number`                    | Añade un encargo en espera y devuelve su ID numérico. Los datos se guardan por referencia.                                                                                     |
| `claim(jobId, workerId): JobToken \| null` | Asigna un encargo en espera a un trabajador libre. Devuelve `null` si el encargo no existe, ya no está en espera o el trabajador está ocupado.                                 |
| `isCurrent(token): boolean`                | Comprueba el objeto original del token de la asignación activa.                                                                                                                |
| `complete(token): boolean`                 | Cierra la asignación como `completed`. Devuelve `false` para un token inválido o antiguo.                                                                                      |
| `cancel(token, requeue = false): boolean`  | Cancela con estado `cancelled` o devuelve el encargo a `queued` con `true`. Libera al trabajador. Devuelve `false` si el token es inválido.                                    |
| `discard(jobId): boolean`                  | Cancela un encargo en espera. Devuelve `false` si no existe o ya no está en espera.                                                                                            |
| `status(jobId): JobStatus \| undefined`    | Devuelve el estado o `undefined` si el registro no existe o salió del historial.                                                                                               |
| `snapshot(): readonly JobSnapshot[]`       | Devuelve registros en orden de alta con `id`, `data`, `status` y `workerId`. Una asignación cerrada conserva el ID del trabajador y un encargo devuelto tiene `null`.          |

## Tipos y propiedad del token

`JobWorkerId` es `number | string`. `JobToken<WorkerId>` contiene `jobId`, `workerId` y `assignment`. Conserva el objeto congelado que devuelve `claim`. La comparación usa identidad de objeto. Las copias, los tokens de otras colas y los de asignaciones anteriores se rechazan aunque sus campos coincidan. `JobStatus` admite `queued`, `claimed`, `completed` y `cancelled`. `JobSnapshot<T, WorkerId>` describe un registro. `JobsOptions.historyLimit` acepta un entero seguro no negativo y vale `JOB_HISTORY_LIMIT` (64) por defecto. Cero elimina de inmediato los registros cerrados. El límite no elimina encargos activos.

## Adaptador ForgeECS

Importa `createJobsEcs` desde `@forge-ecs/jobs/ecs` e instala `@forge-ecs/core@^0.5.0`. Crea el adaptador antes de `world.initialize()` para registrar su componente y sistema de limpieza. Proporciona un `workerId(entity)` estable y único para la cola. Ejecuta las operaciones estructurales fuera de consultas estables.

```ts
import { createWorld } from '@forge-ecs/core';
import { Jobs } from '@forge-ecs/jobs';
import { createJobsEcs } from '@forge-ecs/jobs/ecs';

const world = createWorld();
const jobs = new Jobs<{ part: string }>();
const assignments = createJobsEcs(world, jobs, {
    workerId: (entity) => {
        return entity.id;
    },
});

world.initialize();

try {
    const job = jobs.enqueue({ part: 'antenna' });
    const first = world.newEntity();
    const token = assignments.claim(job, first);

    if (token) {
        first.destroy();
        const replacement = assignments.claim(job, world.newEntity());

        if (replacement) {
            assignments.complete(replacement);
        }
    }
} finally {
    world.dispose();
}
```

| API                                             | Comportamiento                                                                                                                                                                                                                                    |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createJobsEcs(world, queue, options): JobsEcs` | Conecta una cola con un mundo. `JobsEcsOptions` requiere `workerId` y acepta `requeueOnRemove` (por defecto `true`).                                                                                                                              |
| `claim(jobId, entity): JobToken \| null`        | Asigna a una entidad viva del mundo. Devuelve `null` para entidades ajenas o eliminadas, trabajadores ocupados, encargos no disponibles o adaptadores cerrados.                                                                                   |
| `complete(token): boolean`                      | Completa una asignación del adaptador y elimina su marcador de entidad. Devuelve `false` para tokens desconocidos o antiguos.                                                                                                                     |
| `cancel(token, requeue?): boolean`              | Libera la asignación. Con `true` devuelve el encargo a la cola y por defecto lo cancela. Devuelve `false` para tokens desconocidos o antiguos.                                                                                                    |
| `dispose(): void`                               | Libera solo las asignaciones del adaptador. Es seguro repetir la llamada. La eliminación de la entidad y el cierre del mundo también liberan las asignaciones, devolviéndolas a la cola por defecto o cancelándolas con `requeueOnRemove: false`. |

Los tipos exportados `JobsEcs<WorkerId>` y `JobsEcsOptions<WorkerId>` describen el adaptador. Los clones no heredan asignaciones. Si se rechaza un cambio estructural, se puede reintentar la asignación. Cierra las asignaciones mediante el adaptador para eliminar también el marcador de entidad.

## Ejemplos del repositorio

El ejemplo de reparación reasigna el encargo al eliminar la entidad. El ejemplo de almacén selecciona encargos según la prioridad definida por la aplicación.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm --filter @forge-ecs/core build
corepack pnpm --filter @forge-ecs/jobs example
corepack pnpm --filter @forge-ecs/jobs test
```
