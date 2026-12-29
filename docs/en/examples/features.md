# Feature bootstrap

[← Back to examples](../examples.md)

## Purpose

Defines a feature descriptor that registers a component and a one-shot system during bootstrap.

## How it works

1. Define a descriptor with `createFeature` and register the component in `registerTypes`.
2. Register a call-once system that creates an entity using the component.
3. Add the feature to the world and verify bootstrap ordering and exactly one created entity.

## Expected result

The example verifies that the shared registration passes complete and the system creates its expected entity exactly once.

## Run this example

`pnpm dlx @forge-ecs/examples features`

## Source

[https://github.com/VitProg/forge-ecs/blob/main/examples/features.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/features.ts)

::: details Full source

```typescript
import { createFeature, component, createWorld } from '@forge-ecs/core';

const Started = component(() => {
    return { value: false };
});
const StartupFeature = createFeature({
    registerTypes(ecs) {
        ecs.types.component(Started);
    },
    registerSystems(ecs) {
        ecs.systems.addCallOnce((current) => {
            current.newEntity()
                .set(Started, { value: true });
        });
    },
});
const ecs = createWorld();

ecs.features.add(StartupFeature);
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

:::
