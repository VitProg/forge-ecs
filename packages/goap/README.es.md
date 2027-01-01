# @forge-ecs/goap

[English](https://forge-ecs.vikbite.eu/goap) · [Русский](https://forge-ecs.vikbite.eu/ru/goap) · [Español](https://forge-ecs.vikbite.eu/es/goap)

La planificación de acciones orientada a objetivos (GOAP) encuentra una secuencia de acciones que alcanza un objetivo desde el estado actual. Cada acción tiene un coste, precondiciones y efectos previstos. Si un dron de reparación ya tiene herramientas, puede omitir el paso de recogerlas. Si cambia la ruta, la aplicación puede solicitar un plan con los hechos actualizados.

## Planificar a partir de una instantánea

El dominio define hasta 32 hechos booleanos con nombre. Un estado asigna un valor a cada hecho. Los objetivos y las precondiciones son asignaciones parciales. Las acciones forman aristas entre estados. Al aplicar sus efectos previstos se obtiene el estado siguiente. El algoritmo de Dijkstra busca un camino de coste total mínimo. Una misma acción puede conducir a estados distintos en función de los demás hechos. Los empates se resuelven de forma determinista con la misma entrada y el mismo orden de declaración de las acciones. Los ciclos de coste cero terminan porque un estado solo vuelve a la cola si disminuye su mejor coste conocido.

### Preparación

Para probar un paquete local en otro proyecto, instálalo con `npm install ./forge-ecs-goap-0.1.1.tgz`.

Desde la raíz del repositorio de ForgeECS, compila Core y ejecuta los dos ejemplos sin interfaz gráfica. El paquete requiere Node.js 22 o posterior. El punto de entrada `@forge-ecs/goap/planner` funciona sin cargar Core. Importa el controlador ECS desde `@forge-ecs/goap`, que tiene como dependencia de par `@forge-ecs/core@^0.5.0`.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm --filter @forge-ecs/core build
corepack pnpm --filter @forge-ecs/goap example
```

### Ejemplo independiente

El dron recoge herramientas, pasa por un muelle para obtener el permiso, cruza la bahía y repara el reactor. El plan tiene un coste de 6.

```ts
import { defineGoapDomain, planGoap } from '@forge-ecs/goap/planner';

const domain = defineGoapDomain({
    facts: ['hasKit', 'hasClearance', 'atReactor', 'reactorOnline'],
    actions: [
        { id: 'getKit', cost: 1, effects: { hasKit: true } },
        { id: 'crossBay', cost: 1, effects: { atReactor: true } },
        { id: 'visitDock', cost: 2, effects: { atReactor: false, hasClearance: true } },
        {
            id: 'repairReactor',
            cost: 2,
            requires: { atReactor: true, hasKit: true, hasClearance: true },
            effects: { reactorOnline: true },
        },
    ],
});

const result = planGoap(domain, domain.encode({}), { reactorOnline: true });

if (result.status !== 'found' || result.cost !== 6) {
    throw new Error('Expected the drone to repair the reactor for a cost of 6.');
}

console.log(`Drone repair: ${result.steps.join(' → ')} (cost ${result.cost})`);
```

[Código del ejemplo independiente](https://github.com/VitProg/forge-ecs/blob/main/packages/goap/examples/drone-repair.ts)

### API del dominio y del planificador

| API                                       | Comportamiento                                                                                                                                                                                                                       |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `defineGoapDomain({ facts, actions })`    | Compila un dominio de solo lectura. Los nombres de los hechos y los identificadores de acción son cadenas únicas y no vacías. Cada acción tiene `id`, un `cost` finito y no negativo y los campos opcionales `requires` y `effects`. |
| `domain.encode(facts)`                    | Codifica un estado completo como un número de 32 bits sin signo. Los hechos omitidos toman el valor false. Usa el mismo dominio para codificar e interpretar un estado.                                                              |
| `domain.condition(facts)`                 | Compila una asignación parcial en las máscaras sin signo `trueMask` y `falseMask`. Un hecho omitido no impone una precondición y conserva su valor anterior al aplicar los efectos.                                                  |
| `domain.validateState(state)`             | Comprueba que el número sea una máscara de estado sin signo y que solo use bits declarados en el dominio.                                                                                                                            |
| `planGoap(domain, start, goal, options?)` | Busca desde el estado codificado `start` un estado que cumpla el objetivo parcial `goal`.                                                                                                                                            |

`maxExpansions` es un entero seguro no negativo cuyo valor predeterminado es `Number.MAX_SAFE_INTEGER`. `includeStates` vale false por defecto. Una expansión examina los sucesores de un estado. Comprobar si un estado que ya se alcanzó durante la búsqueda cumple el objetivo no consume una expansión.

| Resultado          | Significado                                                                                                                                                                                                                                              |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `found`            | El coste `cost` y los identificadores de acción en orden en `steps`. Con `includeStates`, `states[0]` es el estado de entrada y `states[i + 1]` es el pronóstico después de `steps[i]`. Si el objetivo ya se cumple, el plan está vacío y su coste es 0. |
| `unreachable`      | La búsqueda agotó los estados alcanzables desde la entrada.                                                                                                                                                                                              |
| `budget-exhausted` | Se alcanzó el límite de expansiones con trabajo pendiente de explorar. Aún se desconoce si el objetivo es alcanzable.                                                                                                                                    |

## Ejecutar un plan en ForgeECS

1. Registra los componentes de la aplicación e instala `createGoap` antes de `world.initialize()`. En `readFacts`, codifica el estado observado.
2. Tras inicializar el mundo, crea una entidad y llama a `setGoal`. El sistema de actualización planifica e inicia la primera acción que se pueda ejecutar.
3. Ejecuta las acciones mediante el código de la aplicación. En este ejemplo, recoger las herramientas termina en la primera actualización. La reparación comienza en la segunda y acaba en la tercera.
4. Consulta el estado mediante `snapshot`. Libera el mundo al terminar.

```ts
import { component, createWorld } from '@forge-ecs/core';
import { createGoap, defineGoapDomain } from '@forge-ecs/goap';

const Drone = component(() => {
    return { hasKit: false, reactorOnline: false };
});

const domain = defineGoapDomain({
    facts: ['hasKit', 'reactorOnline'],
    actions: [
        { id: 'getKit', cost: 1, effects: { hasKit: true } },
        {
            id: 'repairReactor',
            cost: 2,
            requires: { hasKit: true },
            effects: { reactorOnline: true },
        },
    ],
});

const world = createWorld();

world.types.component(Drone);

const controller = createGoap(world, domain, {
    readFacts(entity) {
        return domain.encode(entity.read(Drone));
    },
    start(step) {
        if (step.actionId === 'getKit') {
            step.entity.ref(Drone).hasKit = true;

            return 'succeeded';
        }

        return 'running';
    },
    update(step) {
        step.entity.ref(Drone).reactorOnline = true;

        return 'succeeded';
    },
});

world.initialize();

try {
    const drone = world.newEntity()
        .set(Drone, { hasKit: false, reactorOnline: false });

    controller.setGoal(drone, { id: 'reactor-online', facts: { reactorOnline: true } });
    world.update(0.1);
    world.update(0.1);
    world.update(0.1);

    if (
        controller.snapshot(drone)?.status !== 'succeeded' ||
        !drone.read(Drone).reactorOnline
    ) {
        throw new Error('The drone did not repair the reactor.');
    }

    console.log('The drone completed its GOAP plan over three ECS ticks.');
} finally {
    world.dispose();
}
```

[Código del ejemplo de ForgeECS](https://github.com/VitProg/forge-ecs/blob/main/packages/goap/examples/drone-repair-ecs.ts)

### Opciones y métodos del controlador

| Opción                    | Valor predeterminado y comportamiento                                                                                                                                                  |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `readFacts(entity)`       | Obligatoria. Devuelve una máscara codificada con este dominio a partir de los datos actuales de la aplicación.                                                                         |
| `start(step)`             | Obligatoria. Inicia la acción y devuelve `running`, `succeeded` o `failed`.                                                                                                            |
| `update(step, dtSeconds)` | Opcional. Consulta un paso activo en actualizaciones posteriores del mundo y devuelve los mismos estados.                                                                              |
| `cancel(step, reason)`    | Opcional. Detiene el trabajo cancelado o fallido y libera las reservas pendientes.                                                                                                     |
| `order`                   | `0`. Orden del sistema de actualización. Si la aplicación separa las fases, sitúalo después de los sistemas que suministran hechos y antes de los que consumen las órdenes de trabajo. |
| `maxExpansionsPerTick`    | `32`. Presupuesto compartido de expansiones por actualización del controlador, repartido entre agentes por turnos.                                                                     |
| `maxExpansionsPerRequest` | `4096`. Límite total de expansiones de una búsqueda a lo largo de todas sus actualizaciones.                                                                                           |
| `includeStates`           | `false`. Añade las máscaras previstas a los planes aceptados que aparecen en las instantáneas.                                                                                         |

| Método                           | Comportamiento                                                                                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `setGoal(entity, { id, facts })` | Registra una entidad viva o sustituye su objetivo, incrementa la revisión del objetivo y pone la planificación en cola. Cancela el paso en curso.                  |
| `requestReplan(entity)`          | Cancela el paso en curso y pone una nueva búsqueda en cola para la misma revisión del objetivo. Devuelve true si la entidad tiene un objetivo en este controlador. |
| `snapshot(entity)`               | Devuelve una instantánea de solo lectura del agente o `undefined` si la entidad no está registrada o ha dejado de ser válida.                                      |
| `reportStep(step, result)`       | Pone en cola un resultado `succeeded` o `failed` de un ejecutor externo. Devuelve true si acepta el resultado.                                                     |
| `removeAgent(entity)`            | Cancela el paso y elimina su objetivo, su plan y su búsqueda. Devuelve true si el agente estaba registrado. La entidad sigue viva.                                 |
| `dispose()`                      | Cancela todos los pasos activos y detiene el controlador de forma permanente. La liberación del mundo lo llama automáticamente.                                    |

### Contrato de ejecución y cancelación

El controlador vuelve a validar el plan propuesto con hechos recientes antes de aceptarlo y comprueba las precondiciones antes de cada inicio. El objeto `GoapStep` identifica un único intento de ejecución mediante `entity`, `gid`, `goalId`, `goalRevision`, `actionId`, `stepIndex` y `executionId`.

- Para el trabajo síncrono, aplica los efectos reales y devuelve `succeeded` desde `start`. Si el trabajo abarca varias actualizaciones, devuelve `running` y termina a través de `update` o de un resultado externo.
- Si usas un ejecutor externo, conserva el objeto de paso original. Aplica el resultado al estado de la aplicación antes de llamar a `reportStep`. El controlador procesa un resultado enviado fuera de sus callbacks en la siguiente actualización. Una copia del objeto de paso o un resultado duplicado u obsoleto devuelve `false`.
- El controlador confirma que los hechos observados cumplen todos los efectos declarados antes de avanzar. Un paso fallido o un cambio en las condiciones puede activar una nueva planificación a partir de los hechos observados. El ejecutor decide si un paso activo puede continuar, porque iniciarlo puede cambiar sus precondiciones originales.
- Usa `cancel` para detener el trabajo y liberar reservas con los motivos `goal-changed`, `replan-requested`, `step-failed`, `conditions-changed`, `agent-removed`, `entity-removed` o `disposed`. Usa el objeto del paso para identificar el trabajo que se cancela. Si el paso tiene éxito, la aplicación libera o liquida sus propias reservas.

Cambia objetivos, solicita nuevos planes, elimina agentes y libera el controlador fuera de sus callbacks y de las consultas estables de ECS. Los efectos previstos se usan durante la búsqueda. Los sistemas de la aplicación son responsables de los cambios en el mundo y del trabajo externo.

### Presupuestos y ciclo de vida

Una búsqueda puede durar varias actualizaciones. Conserva su instantánea inicial hasta que termine y después comprueba el resultado con los hechos actuales. Ambos presupuestos del controlador admiten enteros seguros no negativos. Un presupuesto por actualización de 0 permite comprobar objetivos sin expandir estados. Un presupuesto por solicitud de 0 permite completar un objetivo ya satisfecho y, si hace falta una expansión, indica que se ha agotado el presupuesto. El presupuesto cuenta expansiones. No limita el tiempo real ni la memoria. Ante un resultado terminal, actualiza los hechos, el objetivo o la configuración que corresponda y solicita una nueva búsqueda.

Cada mundo tiene su propio estado del controlador. Destruir la entidad o llamar a `world.reset()` o `world.load()` elimina los datos de ejecución del agente y cancela el trabajo activo con el motivo `entity-removed`. En esos callbacks, la entidad del paso puede haber dejado de ser válida y los cambios estructurales pueden estar bloqueados. Guarda los datos necesarios en el ejecutor para que pueda liberar el trabajo sin acceder a esa entidad. Llama a `setGoal` por separado para una entidad clonada. Los planes, las búsquedas y los objetivos son datos de ejecución. Para continuar tras una carga, guarda los objetivos por separado en la aplicación y llama a `setGoal` con las entidades vivas restauradas.

### Diagnóstico y errores

Consulta `snapshot(entity).status` en un agente registrado para distinguir `planning`, `running`, `succeeded`, `unreachable` y `budget-exhausted`. Durante `running`, `currentStep` solo está presente mientras hay un intento activo. `stepIndex` indica el progreso y `plan.states` puede mostrar el pronóstico. `goalRevision` y el `executionId` del paso ayudan a correlacionar trabajos y descartar resultados obsoletos. `lastFailure` puede mostrar `failed` o `conditions-changed` después de que se inicie una nueva planificación. Asignar un objetivo borra este diagnóstico.

Un dominio inválido, un hecho desconocido, una asignación no booleana, una máscara inválida o un presupuesto fuera de rango provocan una excepción. Pasar una entidad de otro mundo o caducada a `setGoal` también provoca una excepción. `unreachable`, `budget-exhausted` y el rechazo de un resultado obsoleto son resultados normales. Si `start` o `update` lanza una excepción, el controlador intenta liberar el paso y propaga el error.

### Límites del modelo

El modelo ofrece hasta 32 hechos booleanos, costes de acción fijos y un plan secuencial por agente. Las colecciones, las cantidades y las identidades de los destinos de las acciones requieren una representación en la aplicación. La aplicación se encarga de seleccionar objetivos, mover entidades, asignar trabajos, gestionar reservas y ejecutar en paralelo. La optimalidad se aplica al estado abstracto y a los costes suministrados. Los costes se acumulan como números JavaScript. Elige una escala que mantenga los totales finitos y preserve las diferencias necesarias. El número de estados alcanzables puede crecer de forma exponencial con el número de hechos. Mantén un dominio acotado y fija presupuestos explícitos para búsquedas grandes.

## Demo

La demo Settlement planifica los trabajos necesarios para desarrollar una aldea. La simulación se encarga de los trabajos, el movimiento y las transferencias de recursos. Comunica las condiciones observadas al planificador para que el trabajo pueda reanudarse cuando cambie una ruta bloqueada. [Demo de Settlement](https://forge-ecs.vikbite.eu/es/showcase/settlement) · [Código de Settlement](https://github.com/VitProg/forge-ecs-settlement)
