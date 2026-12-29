# Tags

[Full guide](index.md) · API **0.5.0**

Tags are yes/no markers with no per-entity payload. Use them for classifications such as dead or selected so queries and systems can include or skip entities without storing another data record.

```ts
const Dead = tag({ name: 'dead' });

// Register the tag with ecs.types.tag(Dead) before use.
entity.setTag(Dead);

if (entity.has(Dead)) {
    entity.delete(Dead);
}
```

A tag has no user value or `ref`. Use a tag for an entity flag, a resource for a shared service, and an event or state for an operation/command. `setTag`/`delete` are forbidden inside a stable pass.

## Complete example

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
    throw Error('Tags track presence per entity');
}

const count = ecs.query(all(Visible))
    .count();

if (count !== 1) {
    throw Error('Tag query should select one entity');
}

if (!first.delete(Visible) || first.delete(Visible)) {
    throw Error('Delete reports whether the tag was present');
}

ecs.dispose();
```

`tag()` creates a unique marker type. Its optional name is for diagnostics and does not become an access key. Register a descriptor once per world with `ecs.types.tag(visible)`. Check presence with the same `entity.has` method used for components. `ref`, `set`, and `ensure` do not apply to tags.

| Operation            | Result    | Note                                                              |
| -------------------- | --------- | ----------------------------------------------------------------- |
| `entity.setTag(def)` | `Entity`  | Adds the marker. Repeating the operation does not create a value. |
| `entity.has(def)`    | `boolean` | Checks for this specific registered descriptor.                   |
| `entity.delete(def)` | `boolean` | Removes the tag and reports whether it was present.               |
| `query(all(def))`    | `Query`   | Selects entities where the tag is present.                        |

A tag is part of entity composition. `setTag`/`delete` during a stable query pass are therefore forbidden, just like changes to component presence. Destroying an entity automatically removes all its tags.

---

[← Queries and iteration modes](08-queries.md) · [Contents](index.md) · [Multi components →](10-multi-components.md)
