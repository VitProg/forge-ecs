# Numeric Components

[Full guide](index.md) · API **0.5.0**

Use numeric components for fixed-shape numeric data when a TypedArray column layout fits your workload. They are still ordinary ECS components queried and accessed through the same entity APIs. `numericComponent` stores fields in TypedArray columns indexed by **`Entity.id`**. This is a storage choice, not a different kind of entity:

```ts
const Position = numericComponent({ x: F32, y: F32 });
const Counters = numericComponent({ ticks: U32, score: I32 });
```

| Schema field | Column type  | Checked API                                                          |
| ------------ | ------------ | -------------------------------------------------------------------- |
| F32          | Float32Array | Finite number, rounded to float32. Overflow to Infinity is rejected. |
| F64          | Float64Array | Finite double-precision number.                                      |
| I32          | Int32Array   | Integer from −2147483648 through 2147483647.                         |
| U32          | Uint32Array  | Integer from 0 through 4294967295.                                   |

At the TypeScript level, record properties have type `number`. Field names and column types are inferred from the schema. The schema must be nonempty and contain only numeric fields, with no arrays, objects, or strings. Every field defaults to 0. Call `set` to use a different starting value.

## Object access over columns

```ts
// doc-check: numeric-objects
import { all, createWorld, F32, numericComponent } from '@forge-ecs/core';

const Position = numericComponent({ x: F32, y: F32 });
const Velocity = numericComponent({ x: F32, y: F32 });
const ecs = createWorld();

ecs.types.component(Position)
    .component(Velocity);
ecs.initialize();

const ship = ecs.newEntity()
    .ensure(Position)
    .set(Velocity, { x: 10, y: 2 });
const dt = 0.5;

ecs.query(all(Position, Velocity))
    .forEachStableComponents((p, v) => {
        p.x += v.x * dt;
        p.y += v.y * dt;
    });

if (ship.read(Position).x !== 5) {
    throw Error('Numeric object view');
}

ecs.dispose();
```

`ref` and `forEachComponents`/`forEachStableComponents` callbacks receive accessor objects. A getter/setter reads and writes column cells. A view is created lazily on first access and reused for that component lifetime. Growing backing arrays does not break an active view. `delete`/`set`/`reset`/`dispose` make the old numeric view stale. A later getter/setter throws, and reuse of the ID does not revive the view.

Checked `set` validates the full record, including fields and ranges, first. An invalid record must not partially change a row. A setter such as `p.x = ...` validates that field only. Multiple consecutive field assignments are not a transaction.

Numeric `onDelete` receives a separate plain snapshot of the removed numbers because the previous reference view is already invalidated. This lets a hook read data without using a stale view. Do not treat changes to this snapshot as a way to update ECS data. `onAdd` works with prepared data before it is stored. The result must still match the numeric schema.

`ensure` can add a zero row without hooks or materializing an object view. `add` returns a view and may cost considerably more. Object-style numeric access is not free. Field accesses perform getter/setter and lifetime/range checks.

## Direct columns

```ts
// doc-check: numeric-columns
import { all, createWorld, F32, numericComponent } from '@forge-ecs/core';

const Position = numericComponent({ x: F32, y: F32 });
const Velocity = numericComponent({ x: F32, y: F32 });
const ecs = createWorld();

ecs.types.component(Position)
    .component(Velocity);
ecs.initialize();

const ship = ecs.newEntity()
    .ensure(Position)
    .set(Velocity, { x: 10, y: 2 });
const dt = 0.5;

ecs.query(all(Position, Velocity))
    .forEachColumns((ids, p, v) => {
        const x = p.x;
        const y = p.y;
        const vx = v.x;
        const vy = v.y;

        for (const id of ids) {
            x[id] = x[id] + vx[id] * dt;
            y[id] = y[id] + vy[id] * dt;
        }
    });

if (ship.read(Position).x !== 5) {
    throw Error('Numeric columns');
}

ecs.dispose();
```

With `noUncheckedIndexedAccess`, matching IDs are related to columns through the `QueryEntityIds`/`ColumnIndex` and `QueryNumericColumns` types. Inside `for...of`, `x[id]` is a `number` without `!` because the selected columns' composition and capacity stay stable for the callback. These are type-level changes. No runtime wrappers, checks, or number conversions are added.

Preserve the inferred type with `const x = p.x`. Explicitly widening it to `Float32Array`, creating a `subarray`, or using an arbitrary numeric index returns ordinary checked reads of `number | undefined`. `ids[i]` may also be absent for an arbitrary `i`, so use a presence check or `for...of`.

A separately declared handler can keep a generic scope:

```ts
import type { QueryEntityIds, QueryNumericColumns } from '@forge-ecs/core';

function move<Scope>(
    ids: QueryEntityIds<Scope>,
    p: QueryNumericColumns<typeof position.numeric, Scope>,
    v: QueryNumericColumns<typeof velocity.numeric, Scope>,
): void {
    for (const id of ids) {
        p.x[id] += v.x[id] * dt;
    }
}
// ecs.query(all(position, velocity)).forEachColumns(move);
```

The scope and phantom brand are not runtime identifiers or a borrow checker. Do not mix IDs/columns from different callbacks or retain them for a later frame. TypeScript does not fully validate lifetime or some generalized indexed accesses. The borrowed-buffer contract described below still applies.

Columns can be larger than the matching list and can contain slots for other or removed entities. Iterate **`ids`**, not `0 .. p.x.length`. Write only the rows for the selected entities, according to your filters and game rules.

The `forEachColumns` callback runs once per pass, including when the matching list is empty. Other modes call once for each matching entity.

**IDs and arrays are borrowed only until the callback returns.** Do not save them in state, closures, a promise, or a later frame. Structural changes or growth may replace backing arrays. Do not transfer/detach/resize backing buffers or mutate IDs through a cast. `EntityIds` is readonly at compile time. It is not a runtime security boundary.

Raw TypedArray writes use regular JavaScript semantics. `I32` can truncate fractions and wrap overflow, and `F32` can produce Infinity/NaN. These writes intentionally bypass numeric setter checks. The kernel is responsible for a valid numeric result. A later save may reject invalid data.

## Descriptor and object-view contract

| API                    | Signature                                                       | Purpose and limits                                                           |
| ---------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `numericComponent`     | `numericComponent(schema, options?): NumericDef<typeof schema>` | Creates a regular component descriptor with a nonempty, fixed column schema. |
| `entity.ensure`        | `entity.ensure(def): Entity`                                    | Adds a zero row if the component is absent.                                  |
| `entity.set`           | `entity.set(def, record): Entity`                               | Checks all keys/numbers before writing and replaces the component lifetime.  |
| `entity.ref`           | `entity.ref(def): NumericRecord<S>`                             | Returns a stable mutable object view for this lifetime.                      |
| `def.numeric`          | `NumericSchema`                                                 | Readonly schema for the shape and order of typed columns.                    |
| `NumericSlots.columns` | `NumericColumns<S>`                                             | Low-level arrays. Writes bypass checked setters.                             |

The schema is copied and frozen when the descriptor is created. Allowed formats are `F32`, `F64`, `I32`, and `U32`. Values must be finite. Signed/unsigned integers are checked for integer-ness and range. F32 values are normalized through float32 rounding. If validation fails, the whole row remains unchanged. A regular object view retains its lifetime reference and becomes stale after deletion/replacement. This protects the object API. Direct columns allow unchecked writes and require separate adherence to the lifetime contract.

---

[← Components](06-components.md) · [Contents](index.md) · [Queries and iteration modes →](08-queries.md)
