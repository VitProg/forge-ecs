# 2D inverse kinematics

[Changelog](changelog/ik.md)

`@forge-ecs/ik` is a standalone TypeScript math package for fixed-size 2D chains. It provides a constraint-aware FABRIK-style solver without a dependency on Forge ECS or a renderer.

## Basic use

```ts
import { createChain2D } from '@forge-ecs/ik';

const chain = createChain2D({
    base: { x: 0, y: 0 },
    baseDirection: { x: 1, y: 0 },
    segments: [
        { length: 1, minAngle: -Math.PI, maxAngle: Math.PI },
        { length: 1, minAngle: -Math.PI, maxAngle: Math.PI },
    ],
});

const result = chain.solve({ x: 1, y: 1 });
const endEffector = chain.getJoint(chain.jointCount - 1);
```

Coordinates are Cartesian with positive Y upward. Angles use radians and positive values rotate counterclockwise. Each segment's `minAngle` and `maxAngle` are relative to the preceding segment direction. The first segment is relative to `baseDirection`. The input configuration is copied when the chain is created.

`solve(target, options?)` returns `reached`, endpoint `error`, and `iterations`. It reports success only when the measured endpoint error is within the requested tolerance. Iterations have a finite cap. Unreachable targets and joint limits can prevent reaching the target, and constrained FABRIK does not promise a globally optimal pose. `setBase` translates the current pose. `resetPose` restores the configured straight/default pose. `getJoint` and `base` return fresh point snapshots. Internal coordinate buffers are reused during solving, while getters and result objects are caller-owned snapshots.

## Examples

The package includes a Node command-line example and a browser Canvas2D arm. From `packages/ik`, run:

```sh
corepack pnpm run example
corepack pnpm run build
node examples/browser/serve.mjs
```

The browser server listens only on `127.0.0.1:4178`. Open `http://127.0.0.1:4178/` and drag the target with a mouse or touch. The example shows a three-link constrained arm and the solver's current endpoint error.

Browser source: [`arm-canvas.ts`](https://github.com/VitProg/forge-ecs/blob/main/packages/ik/examples/browser/arm-canvas.ts).

See the package [README](https://github.com/VitProg/forge-ecs/tree/main/packages/ik) for the full input validation and limits. It is published under the MIT license.
