# Guardar y cargar

[Guía completa](index.md) · API **0.5.0**

Usa snapshots cuando la aplicación necesite guardar y restaurar después datos del mundo con el esquema registrado explícitamente. `World.save` devuelve una cadena JSON con el snapshot lógico versión 1. `World.load` la acepta y puede recibir un callback opcional `(world) => void` para reconstruir cachés del juego.

```ts
// doc-check: snapshot
import {
    all,
    component,
    createWorld,
    flatCodec,
    numericComponent,
    I32,
} from '@forge-ecs/core';

const Position = component(
    () => {
        return { x: 0, y: 0 };
    },
    {
        stableId: 'position.v1',
        codec: flatCodec({ x: 0, y: 0 }),
    },
);
const Score = numericComponent({ value: I32 }, { stableId: 'score.v1' });

function makeWorld() {
    const w = createWorld();

    w.types.component(Position)
        .component(Score);
    w.initialize();

    return w;
}

const source = makeWorld();
const old = source.newEntity()
    .set(Position, { x: 7, y: 3 })
    .set(Score, { value: 42 });
const json = source.save();
const loaded = makeWorld();

loaded.load(json);

let found = 0;

loaded.query(all(Position, Score))
    .forEachComponents((p, score) => {
        if (p.x !== 7 || score.value !== 42) {
            throw Error('Snapshot');
        }

        found++;
    });

if (found !== 1 || loaded.isAlive(old.gid)) {
    throw Error('Identidad del mundo');
}

source.dispose();
loaded.dispose();
```

## Qué se incluye en el snapshot

| Datos                              | Condición                                           |
| ---------------------------------- | --------------------------------------------------- |
| entities, id/generation            | Se guardan las entities vivas, incluidas las vacías |
| Components, tags, Multi, relations | Solo descriptors con `stableId` explícito           |
| state                              | Descriptors de state registrados con `stableId`     |
| Resources                          | Recursos owned con `stableId`                       |
| event queues/receivers             | No se guardan                                       |
| systems/features/suscripciones     | No se guardan ni se recrean al cargar               |
| dirty masks/runtime handles        | No forman parte del formato de datos lógicos        |
| aliases `state.resource`           | No se duplican como recursos owned                  |

El mundo que recibe los datos debe tener los esquemas registrados de antemano. Se rechazan IDs desconocidos o duplicados y payloads no válidos. En state debe coincidir el conjunto de esquemas persistibles. Los resources con esquema de carga ya deben existir en el mundo receptor.

## flatCodec

`flatCodec(template)` sirve para registros planos de string/number/boolean/null. Define una forma conocida y valida la entrada de tipo unknown. Las colecciones anidadas, unions, runtime handles, EntityGID y clases necesitan un `Codec` propio.

Sin un codec explícito, un componente ordinario puede recordar la forma plana de un valor creado antes, pero un mundo vacío nuevo todavía no la conoce. La factory no se ejecuta solo para descubrir el esquema. Para cargar de forma fiable en un mundo frío, define un `flatCodec` o custom codec. `numericComponent` ya tiene un esquema explícito y un codec validador por defecto.

## Codec propio

```ts
// doc-check: custom-codec
import { all, component, createWorld } from '@forge-ecs/core';
import type { Codec, EntityGID } from '@forge-ecs/core';

interface FollowData {
    target: EntityGID;
}

const followCodec: Codec<FollowData> = {
    write: (value, context) => {
        return { target: context.encodeGid(value.target) };
    },
    read: (raw, context) => {
        if (typeof raw !== 'object' || raw === null || !('target' in raw)) {
            throw new TypeError('Payload de follow no válido');
        }

        return { target: context.decodeGid(raw.target) };
    },
};
const Follow = component<FollowData>(
    () => {
        throw Error('follow requiere un Set explícito con un destino válido');
    },
    { stableId: 'follow.v1', codec: followCodec },
);
const ecs = createWorld();

ecs.types.component(Follow);
ecs.initialize();

const target = ecs.newEntity();

ecs.newEntity()
    .set(Follow, { target: target.gid });

const oldGid = target.gid;

ecs.load(ecs.save());
ecs.query(all(Follow))
    .forEachComponents((follow) => {
        if (!ecs.resolve(follow.target) || ecs.isAlive(oldGid)) {
            throw Error('Actualización de gid');
        }
    });
ecs.dispose();
```

`Codec.write` recibe un valor tipado y `CodecContext`, y devuelve datos serializables. `read` recibe unknown, debe validar la forma y devolver un valor correcto. `encodeGid`/`decodeGid` comprueban las referencias y las restauran en el epoch del mundo receptor; `world Symbol` no se traslada directamente a JSON.

## Secuencia de load

1. Comprobar safe point, envoltorio JSON, esquemas, IDs/generations, codecs, state y resources.
2. Limpiar las entities y colas antiguas; cambiar epoch.
3. Crear wrappers e instalar datos nuevos con su ciclo de vida.
4. Restaurar resources/state conservando la instancia de state y la identidad de sus aliases.
5. Ejecutar `onRestored` de state y el callback de load.

Si la validación del JSON/codec falla antes de la limpieza, se conservan las entities antiguas. Si falla el ciclo de vida o la restauración después de comenzar la aplicación, se limpian las entities restauradas; no se garantiza volver automáticamente al mundo anterior ni hacer rollback atómico de todos los state/resources. Para JSON externo no confiable, limita también el tamaño y el número de entities desde la aplicación.

Ejecuta `save`, `load`, `reset` y `dispose` en un **safe point**: fuera de Query, callbacks del ciclo de vida o de sistemas, dispatch de state y lectura de eventos. Por ejemplo, la interfaz puede emitir una solicitud de guardado y el host llamar a `ecs.save` después de `ecs.update`. Se rechaza llamar a `save` desde un sistema update aunque ese sistema no haya iniciado una Query.

## Esquema, codec y límites de ownership

`stableId` forma parte del esquema persistible, no es una clave de búsqueda de runtime. Solo se indica cuando un descriptor concreto debe sobrevivir a la serialización. Dos descriptors del mismo mundo con idéntico `stableId` entran en conflicto; el mundo receptor debe registrar previamente los descriptors correspondientes. Renombrar un ID cambia el formato y exige una decisión de migración en la aplicación.

Un codec implementa `write(value, context)` y `read(raw, context)`. `read` recibe `unknown`, así que debe comprobar el tipo de objeto, los campos obligatorios, los rangos numéricos y las referencias. El valor devuelto debe ser válido para runtime component/state. Un codec no debe crear recursos nativos ni suponer que el JSON procede de un guardado confiable. Para referencias de entidades, usa `context.encodeGid` y `context.decodeGid` para restaurar la generación y el nuevo epoch del mundo.

La validación se realiza antes de limpiar las entities antiguas. Los errores del envoltorio, `stableId` desconocidos o codecs mantienen el mundo actual. Después empieza la aplicación: los hooks de ciclo de vida, la restauración de state y el callback pueden lanzar una excepción, y no se garantiza un rollback completo. Por eso, los codecs deben ser puros y validar; el ownership nativo debe adquirirse en hooks normales de ciclo de vida que tengan limpieza correspondiente. `onRestored` sirve para reconstruir cachés derivadas, y el callback `load` recibe el mundo listo para la integración final.

El snapshot solo incluye valores lógicos marcados explícitamente para persistencia. Las colas/receivers de event, los sistemas, las instancias de feature y los runtime handles no se restauran desde JSON. En un proceso nuevo, vuelve a conectar las integraciones del host mediante el bootstrap normal. Al cargar un mundo existente, sus features y sistemas registrados permanecen; después del cambio de epoch, reconstruye sus cachés derivadas de entities.

## Validar un custom codec antes de aplicar los datos

```ts
// doc-check: arch-snapshot-codec-validation
import { all, component, createWorld } from '@forge-ecs/core';
import type { Codec } from '@forge-ecs/core';

interface Settings {
    volume: number;
}

const settingsCodec: Codec<Settings> = {
    write(value) {
        return { volume: value.volume };
    },
    read(raw) {
        if (
            typeof raw !== 'object' ||
            raw === null ||
            !('volume' in raw) ||
            typeof raw.volume !== 'number' ||
            !Number.isFinite(raw.volume) ||
            raw.volume < 0 ||
            raw.volume > 1
        ) {
            throw new TypeError('Snapshot de configuración no válido');
        }

        return { volume: raw.volume };
    },
};
const Settings = component(
    () => {
        return { volume: 0.5 };
    },
    { stableId: 'example.settings.v1', codec: settingsCodec },
);
const ecs = createWorld();

ecs.types.component(Settings);
ecs.initialize();

const entity = ecs.newEntity()
    .set(Settings, { volume: 0.8 });
const validSnapshot = ecs.save();
const invalidSnapshot = validSnapshot.replace('0.8', '4');

try {
    ecs.load(invalidSnapshot);

    throw Error('La entrada inválida del codec debe fallar');
} catch (error) {
    if (!(error instanceof TypeError)) {
        throw error;
    }
}

if (
    !ecs.isAlive(entity.gid) ||
    ecs.query(all(Settings))
        .one()
        ?.read(Settings).volume !== 0.8
) {
    throw Error('La validación debe ocurrir antes de limpiar el mundo actual');
}

ecs.dispose();
```

El ejemplo cambia deliberadamente un escalar dentro del JSON y muestra únicamente la garantía de validación previa a la aplicación. No afirma que los hooks del ciclo de vida sean transaccionales una vez iniciada la restauración. En un formato real, valida cada campo según las reglas del dominio y cambia la versión de `stableId` si se introducen modificaciones incompatibles en el esquema.

---

[← Cambios detallados de estado](17-detailed-state.md) · [Índice](index.md) · [Errores, ownership y liberación →](19-errors-and-ownership.md)
