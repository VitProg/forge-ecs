# Storage and memory

[Full guide](index.md) · API **0.4.0**

This chapter explains how the current storage model affects memory and iteration choices. Read it when deciding between object and numeric components, working with sparse entity IDs, or investigating a workload that may benefit from a different query traversal. For measurements, use the benchmark results and methodology in chapter 24.

## Object storage

Data is indexed by entity ID. Presence is stored in a `Uint32` bitmap for each type. A query intersects required masks and subtracts excluded masks. This is not a full archetype storage model. Cost is not determined only by the number of matching entities, especially when building a cache over a sparse world.

Hot resolution of a registered type uses a numeric runtime index with a token-identity check. A Map remains for registration and infrequent fallback. External access through string component names is not required.

## Numeric storage

Each field has a TypedArray whose length can grow to the capacity of the ID space. Allocation grows with the maximum ID in use, not only with the number of entities that have the component. Account for memory in highly sparse schemas. In addition to the fields themselves, there are presence and revision data, view references, and ECS masks. “Two F32 fields use exactly 8 bytes per entity across the entire ECS” is an incorrect estimate.

## Choosing an iteration method

Current measurement tables, methodology, and recommendations are collected in the single [benchmark section](24-benchmarks.md). Choose an API for the contract you need and measure your application's actual workload.

## Low-level NumericSlots

The exported NumericSlots is a standalone numeric store without World. Most applications only need `numericComponent` and Query.

```ts
// doc-check: numeric-slots
import { I32, NumericSlots } from '@forge-ecs/core';

const slots = new NumericSlots({ value: I32 }, 64);

slots.ensure(3);
slots.set(3, { value: 12 });

const view = slots.get(3);

if (!view) {
    throw Error('Missing numeric row');
}

view.value++;

if (slots.columns.value[3] !== 13 || slots.count !== 1) {
    throw Error('NumericSlots');
}

slots.delete(3);
slots.release();
```

API: `schema`, `columns`, `capacity`, `count`, `has(id)`, `get(id)`, `snapshot(id)`, `validate(value)`, `set(id,value)`, `ensure(id)`, `delete(id)`, `clear()`, `release()`, `keys()`.

`get` returns a checked view or `undefined`; `snapshot` returns a plain copy or `undefined`; `validate` checks a record without installing it; `set` copies numbers into a row; `ensure` creates zero values while preserving an existing row. `clear` resets presence, while `release` also returns backing buffers. Old views do not become valid again after reuse. The `columns` object is stable and reads current arrays, but a previously retrieved TypedArray does not grow after a capacity increase. NumericSlots has no world guard, gid, ECS systems, or lifecycle descriptor. Do not use it to bypass World protections.

This chapter describes storage contracts and data ownership. Current iteration measurements, profiles, and API selection guidance are collected in the single [benchmarks and API selection section](24-benchmarks.md).

---

[← Errors, ownership, and cleanup](19-errors-and-ownership.md) · [Contents](index.md) · [Benchmarks and API selection →](24-benchmarks.md) · [Recipes](21-recipes.md)
