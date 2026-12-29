# Etiquetas

[Guía completa](index.md) · API **0.4.0**

Las etiquetas son marcas de sí/no sin datos propios por entidad. Úsalas para estados como dead o selected, de modo que consultas y sistemas puedan incluir o excluir entidades sin guardar otro record.

```ts
const Dead = tag({ name: 'dead' });

// Register the tag with ecs.types.tag(Dead) before use.
entity.setTag(Dead);

if (entity.has(Dead)) {
    entity.delete(Dead);
}
```

Un tag no tiene un value ni un `ref` de usuario. Usa un tag para marcar una entidad; para un servicio compartido utiliza resource, y para una operación o comando, event o state. `setTag` y `delete` están prohibidos durante un recorrido stable.

## Ejemplo completo

```ts
// doc-check: data-tags-basics
import { all, createWorld, tag } from '@forge-ecs/core';

const Visible = tag({ name: 'visible' });
const ecs = createWorld();

ecs.types.tag(Visible);
ecs.initialize();

const first = ecs.newEntity();
const second = ecs.newEntity();

first.setTag(Visible);

if (!first.has(Visible) || second.has(Visible)) {
    throw Error('Los tags indican presencia por entidad');
}

const count = ecs.query(all(Visible))
    .count();

if (count !== 1) {
    throw Error('La query del tag debe seleccionar una entidad');
}

if (!first.delete(Visible) || first.delete(Visible)) {
    throw Error('Delete indica si el tag estaba presente');
}

ecs.dispose();
```

El descriptor `tag()` crea un tipo de indicador único. El nombre es opcional, sirve para diagnóstico y no se convierte en una clave de acceso. Registra el descriptor una sola vez por mundo mediante `ecs.types.tag(visible)`. La presencia se comprueba con `entity.has`, igual que la de un componente, pero `ref`, `set` y `ensure` no se aplican a tags.

| Operación            | Resultado | Nota                                                      |
| -------------------- | --------- | --------------------------------------------------------- |
| `entity.setTag(def)` | `Entity`  | Añade el tag; repetirlo no crea un value                  |
| `entity.has(def)`    | `boolean` | Comprueba la presencia del descriptor registrado concreto |
| `entity.delete(def)` | `boolean` | Elimina el tag e indica si estaba presente                |
| `query(all(def))`    | `Query`   | Selecciona entidades con ese tag                          |

Un tag forma parte de la composición estructural de la entidad. Por eso, `set`/`delete` están prohibidos durante un recorrido stable, igual que los cambios en la presencia de componentes. Al eliminar la entidad, se quitan automáticamente todos sus tags.

---

[← Consultas y modos de iteración](08-queries.md) · [Índice](index.md) · [Componentes de registros múltiples →](10-multi-components.md)
