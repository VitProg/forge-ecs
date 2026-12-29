# Descriptors and Types

[Full guide](index.md) · API **0.5.0**

Descriptors are the stable keys the ECS uses to register each data type while retaining its TypeScript shape. Define one at module scope so every system refers to the same runtime identity. A descriptor is a unique object that carries both runtime identity and a TypeScript data type:

```ts
const Position = component(() => {
    return { x: 0, y: 0 };
});
const Enemy = tag();
```

Two calls to `component`, even with the same fields and names, create **different component types** for the ECS. Define descriptors once at module scope and import them into systems. Do not create `component(...)` inside an update.

Access data through `position`, not through a string such as `"position"`. The optional `name` helps debugging, while `stableId` identifies a persisted JSON schema. Internal `key: symbol` and `runtimeId` values are not user IDs or save formats.

```ts
const Position = component(
    () => {
        return { x: 0, y: 0 };
    },
    {
        name: 'position',
        stableId: 'game.position.v1',
    },
);
```

Types are inferred for factories, `set` parameters, `ref`, events, resources, state, and Query callback arguments. `NoInfer` and an invariant token prevent an invalid value from widening the descriptor type.

```ts
entity.set(position, { x: 1, y: 2 });
// entity.set(position, { x: "1", y: 2 }); // TypeScript error.
// entity.ref(position).speed = 5;           // Unknown field.
```

TypeScript cannot prove that a component is present or that an entity remains current over time. Runtime checks handle that. The type `number` also does not prove that a value is an integer or within the I32 range. The checked numeric API performs that validation.

All value descriptors support `name`, `stableId`, `clone`, `onAdd`, `onDelete`, and `codec` according to their contracts. Event ownership differs from component ownership. Event `clone` runs on send, and component lifecycle hooks do not run for events.

## Three different identifiers

| Value             | Purpose                                        | Usable as a save format?                       |
| ----------------- | ---------------------------------------------- | ---------------------------------------------- |
| Descriptor itself | Data access and its associated TypeScript type | No. It is a runtime object.                    |
| `name`            | Readable label in diagnostics                  | No. Duplicate names are allowed.               |
| `stableId`        | Registered schema key in a JSON snapshot       | Yes. The application defines and maintains it. |

The internal `runtimeId` helps the implementation build fast tables. It depends on descriptor creation within a process and does not replace `stableId`. Entity IDs and `entity.gid` are not schema identifiers either.

## Identical fields do not merge descriptors

```ts
// doc-check: core-descriptor-identity
import { component, createWorld } from '@forge-ecs/core';

const Position = component(
    () => {
        return { x: 0 };
    },
    { name: 'position' },
);
const AnotherPosition = component(
    () => {
        return { x: 0 };
    },
    { name: 'position' },
);
const ecs = createWorld();

ecs.types.component(Position)
    .component(AnotherPosition);
ecs.initialize();

const entity = ecs.newEntity()
    .set(Position, { x: 10 });

if (!entity.has(Position) || entity.has(AnotherPosition)) {
    throw new Error('Descriptors must be independent');
}

ecs.dispose();
```

A common mistake is to call a descriptor factory from a function that runs every frame. Instead of accessing the existing component, each call creates a new key. Define the descriptor once and export it from the schema module.

## What the compiler checks and what runtime checks

The compiler associates a descriptor with its data shape, query tuple arguments, and event payload. For example, `set(position, value)` should not infer a wider `position` type from an invalid `value`.

Runtime checks validate entity lifetime, world ownership, component presence, structural guards, and checked numeric ranges. An `as` cast does not perform those checks and does not make a stale reference safe. Readonly views of regular objects are shallow. A nested collection does not become immutable by itself.

---

[← First working example](03-quick-start.md) · [Contents](index.md) · [World and entity lifetimes →](05-world-and-entities.md)
