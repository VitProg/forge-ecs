# Feature bootstrap

[← Back to examples](../examples.md)

## Purpose

Defines a `FeatureBase` implementation that registers a component and a one-shot system during bootstrap.

## How it works

1. Implement a `FeatureBase` that registers a component during `registerTypes`.
2. Register a call-once system that creates an entity using the component.
3. Add the feature to the world and verify bootstrap ordering and exactly one created entity.

## Expected result

The example verifies that the shared registration passes complete and the system creates its expected entity exactly once.

## Run this example

`pnpm build`

`node dist/examples/features.js`

## Source

[https://github.com/VitProg/forge-ecs/blob/main/examples/features.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/features.ts)

<details>
<summary>Full source</summary>

Complete source code follows.

```typescript
import { FeatureBase, component, createWorld } from '../src/index.js';
import type { World } from '../src/index.js';

const Started = component(() => {
    return { value: false };
});

class StartupFeature extends FeatureBase {
    override registerTypes(world: World): void {
        world.types.component(Started);
    }

    override registerSystems(world: World): void {
        world.systems.addCallOnce((current) => {
            current.newEntity()
                .set(Started, { value: true });
        });
    }
}
const ecs = createWorld();

ecs.features.add(new StartupFeature());
ecs.initialize();

if (
    ecs.query()
        .count() !== 1 ||
    !ecs.query()
        .first()
        ?.read(Started).value
) {
    throw new Error('Feature bootstrap did not register types before one-shot systems');
}

ecs.dispose();
console.log('features: shared bootstrap registration and call-once system');
```

</details>
