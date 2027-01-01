# @forge-ecs/jobs

[English](https://forge-ecs.vikbite.eu/jobs) · [Русский](https://forge-ecs.vikbite.eu/ru/jobs) · [Español](https://forge-ecs.vikbite.eu/es/jobs)

Jobs guarda encargos tipados y asigna cada encargo a un trabajador. Cada trabajador puede tener una asignación activa por cola. La aplicación decide quién puede aceptar cada encargo, cómo se aplican las prioridades y qué ocurre con los recursos durante el trabajo.

## Asignar y reasignar un encargo

La exportación principal funciona sin navegador ni ForgeECS Core. Requiere Node.js 22 o posterior. En el ejemplo, la orden de reparación vuelve a la cola al perder el contacto con el primer dron.

Para probar un paquete local en otro proyecto, instálalo con `npm install ./forge-ecs-jobs-0.1.1.tgz`. Instala también ForgeECS Core si vas a usar el adaptador ECS.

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
```

### API de la cola

| API                               | Comportamiento                                                                                                                                                 |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `new Jobs<T, WorkerId>(options?)` | Crea una cola independiente. Los datos del encargo usan el tipo `T`. Los identificadores de trabajador son numéricos por defecto y también pueden ser cadenas. |
| `enqueue(data)`                   | Guarda los datos y devuelve el identificador numérico del encargo en espera.                                                                                   |
| `claim(jobId, workerId)`          | Devuelve un token para la asignación. Devuelve `null` si el encargo no existe, no está disponible o el trabajador ya tiene una asignación en la cola.          |
| `isCurrent(token)`                | Comprueba que el objeto original del token corresponde a una asignación activa.                                                                                |
| `complete(token)`                 | Cierra la asignación con estado `completed`. Devuelve `false` si el token es inválido.                                                                         |
| `cancel(token, requeue = false)`  | Cierra la asignación con estado `cancelled` o devuelve el encargo a `queued` si `requeue` es verdadero. Devuelve `false` si el token es inválido.              |
| `discard(jobId)`                  | Cancela un encargo en espera. Devuelve `false` si no existe o ya salió de la cola.                                                                             |
| `status(jobId)`                   | Devuelve `queued`, `claimed`, `completed`, `cancelled` o `undefined` si el encargo no figura en la cola ni en su historial.                                    |
| `snapshot()`                      | Devuelve los encargos conocidos en orden de alta. Cada registro contiene `id`, `data`, `status` y `workerId`.                                                  |

Conserva el objeto original del token para completar o cancelar. Las copias, los tokens de otra cola y los de asignaciones anteriores son inválidos. Devolver un encargo a la cola libera al trabajador y conserva la posición original del encargo en la instantánea. Los datos se guardan por referencia. `historyLimit` admite un entero seguro no negativo y su valor por defecto es `JOB_HISTORY_LIMIT` (64). Con 0, los encargos cerrados se eliminan de inmediato. El límite de historial no afecta a los encargos activos.

## Vincular las asignaciones a entidades de ForgeECS

`@forge-ecs/jobs/ecs` requiere `@forge-ecs/core@^0.5.0`. Crea el adaptador antes de inicializar el mundo. El adaptador verifica que el trabajador pertenece a su mundo y libera el encargo al destruir la entidad. También libera sus asignaciones al cerrar el adaptador o el mundo. Con `requeueOnRemove: false`, esas órdenes se cancelan definitivamente.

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

const job = jobs.enqueue({ part: 'antenna' });
const worker = world.newEntity();
const token = assignments.claim(job, worker);

if (token) {
    assignments.complete(token);
}

world.dispose();
```

Proporciona un identificador estable para cada entidad mediante `workerId`. `claim(jobId, entity)` devuelve `null` si la entidad ha caducado o pertenece a otro mundo, el encargo no está disponible, el trabajador está ocupado o el adaptador se ha cerrado. Usa `complete(token)` y `cancel(token, requeue?)` para cerrar las asignaciones emitidas por el adaptador. Realiza estas operaciones fuera de las consultas estables, en los puntos donde ForgeECS permite cambios estructurales. Una entidad clonada puede recibir una asignación independiente.

`assignments.dispose()` libera únicamente las asignaciones que gestiona ese adaptador. Por defecto, los encargos pendientes vuelven a la cola. La cola funciona de forma síncrona y se guarda en memoria. La aplicación selecciona y ejecuta los encargos, y decide cuándo reintentar o guardar el trabajo.

## Ejecutar los ejemplos

En el ejemplo de reparación, otro dron toma la orden tras eliminar la entidad original. El ejemplo del almacén selecciona las órdenes en espera por prioridad en un proceso sin interfaz.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm --filter @forge-ecs/core build
corepack pnpm --filter @forge-ecs/jobs example
corepack pnpm --filter @forge-ecs/jobs test
```
