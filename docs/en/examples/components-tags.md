# Object and numeric components, tags

[← Back to examples](../examples.md)

## Purpose

Shows ordinary object components, a numeric component, `tag`, `setTag`, `hasAll`, `read`, and `ref`.

## How it works

1. Register object `Profile`, numeric `Position`, and the presence-only `Selected` tag.
2. Set all three on one entity and update the profile through `ref`.
3. Check `hasAll` and `read`, then verify an empty entity reports absence through `tryGet` and `hasAny`.

## Expected result

It verifies that data can be mutated through a reference, a tag records presence without payload, and optional component lookup behaves as expected.

## Run this example

`pnpm build`

`node dist/examples/components-tags.js`

## Source

[https://github.com/VitProg/forge-ecs/blob/main/examples/components-tags.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/components-tags.ts)

<details>
<summary>Full source</summary>

Complete source code follows.

```typescript
import { all, component, createWorld, F32, numericComponent, tag } from '../src/index.js';

const Profile = component(() => {
    return { label: 'new', score: 0 };
});
const Position = numericComponent({ x: F32, y: F32 });
const Selected = tag();
const ecs = createWorld();

ecs.types.component(Profile)
    .component(Position)
    .tag(Selected);
ecs.initialize();

const entity = ecs.newEntity()
    .set(Profile, { label: 'pilot', score: 7 })
    .set(Position, { x: 3, y: 5 })
    .setTag(Selected);

entity.ref(Profile).score++;

if (!entity.hasAll(Profile, Position, Selected) || entity.read(Profile).score !== 8) {
    throw new Error('Object component or tag contract failed');
}

const absent = ecs.newEntity();

if (absent.tryGet(Profile) !== undefined || absent.hasAny(Selected, Profile)) {
    throw new Error('Absent component lookup failed');
}

ecs.dispose();
console.log('components-tags: object and numeric data, presence-only tag');
```

</details>
