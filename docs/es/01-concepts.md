# Conceptos básicos

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

[Guía completa](index.md) · API **0.4.0**

**World** es un contenedor independiente de entidades, datos, sistemas y eventos. Los mundos no comparten entidades ni recursos. Un mundo no es un singleton global.

**Entity** representa la identidad de un objeto del juego. No contiene la lógica del juego. La posición, la velocidad, la salud y los indicadores se añaden por separado.

Un **component** contiene datos de un tipo asociados a una entidad. Un **tag** indica únicamente la presencia de una característica. **Multi** permite guardar varias entradas del mismo tipo en una entidad. Una **relation** es un vínculo dirigido con otra entidad.

Una **Query** selecciona entidades vivas según la presencia o ausencia de tipos. Un **System** procesa datos durante una etapa del host. Una **Feature** agrupa el registro de tipos, estado, servicios y sistemas.

Un **event** transmite mensajes tipados a receptores independientes. **state** almacena datos a nivel de feature o juego y agrupa sus cambios en notificaciones. El almacenamiento de componentes y el estado resuelven problemas distintos: el seguimiento dirty del estado no detecta automáticamente las escrituras en componentes.

La aplicación anfitriona se ocupa de la ventana, PixiJS, la física, la entrada, el ciclo de juego, la pausa y los archivos de guardado. ECS no inicia por sí mismo un temporizador ni `requestAnimationFrame`.

## Dónde guardar los datos

| Necesidad                                     | Mecanismo de ForgeECS | Motivo                                                                          |
| --------------------------------------------- | --------------------- | ------------------------------------------------------------------------------- |
| Posición de cada proyectil                    | Componente            | El valor pertenece a una entidad y participa en consultas                       |
| Indicador «muerto»                            | Tag                   | Importa la presencia, no un payload                                             |
| Varios impactos durante un frame              | Componente Multi      | Una entidad puede tener varias entradas del mismo esquema                       |
| Referencia al propietario                     | Relation              | El destino tiene ciclo de vida y los vínculos participan en consultas de grafos |
| Renderer o reloj compartido                   | Resource              | Un servicio para todo el mundo, en vez de una instancia por entidad             |
| Orden de aplicar daño                         | Event                 | Varios receptores independientes pueden leer el mensaje                         |
| Puntuación, arma seleccionada y configuración | State                 | Se necesitan setters, acumulación de secciones dirty y notificación de cambios  |

La existencia de un campo `health` no determina por sí sola el mecanismo. La salud de miles de NPC puede guardarse cómodamente en componentes, mientras que el estado agregado del HUD puede vivir en state. Un adaptador entre ambos actualiza state después de aplicar los cambios del juego, para que la interfaz no tenga que recorrer todas las entidades.

## Ciclo de vida mínimo

```ts
// doc-check: core-concepts
import { all, component, createWorld } from 'forge-ecs';

const Health = component(() => {
    return { value: 100 };
});
const ecs = createWorld();

ecs.types.component(Health);
ecs.initialize();

const entity = ecs.newEntity()
    .ensure(Health);

ecs.query(all(Health))
    .forEachComponents((value) => {
        value.value -= 10;
    });

if (entity.read(Health).value !== 90) {
    throw new Error('El componente no cambió');
}

ecs.dispose();
```

El descriptor `health` es una clave de esquema, la entidad posee el registro y `value` en el callback es el propio registro del componente. Son tres objetos con responsabilidades distintas. No se buscan componentes comparando cadenas.

## Lo que no ocurre automáticamente

- Añadir un componente no crea un objeto visual ni un cuerpo físico si la aplicación no proporciona los hooks o sistemas correspondientes.
- Escribir en un componente no emite un changed-event de state. Son contratos distintos.
- Crear un sistema no lo registra en el mundo: una factory establece los tipos, y `ecs.systems.addUpdate` conecta su ejecución.
- `createWorld` no inicia el ciclo de juego. El host ejecuta las etapas.

---

[Índice](index.md) · [Instalación e inicio →](02-installation.md)
