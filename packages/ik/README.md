# @forge-ecs/ik

[Changelog](CHANGELOG.md)

A small TypeScript library for fixed-size, constraint-aware 2D inverse kinematics. It uses a FABRIK-style backward/forward solver and has no runtime dependency on Forge ECS, PixiJS, or a rendering engine.

## Install

```sh
npm install @forge-ecs/ik
```

## Create and solve a chain

```ts
import { createChain2D } from '@forge-ecs/ik';

const arm = createChain2D({
    base: { x: 0, y: 0 },
    baseDirection: { x: 1, y: 0 },
    segments: [
        { length: 1, minAngle: -Math.PI, maxAngle: Math.PI },
        { length: 1, minAngle: -Math.PI, maxAngle: Math.PI },
    ],
});

const result = arm.solve({ x: 1, y: 1 });
const endEffector = arm.getJoint(arm.jointCount - 1);
```

Coordinates use Cartesian 2D with positive Y upward. Angles are radians, positive counterclockwise. Each segment's limits are relative to the preceding segment direction, while the first segment is relative to `baseDirection`. The input configuration is copied on creation.

`solve` returns `{ reached, error, iterations }`. `reached` means the measured endpoint error is within `tolerance`. Iterations are bounded and can stop before the target is reached, especially with joint limits or unreachable targets. The solver does not promise a globally optimal pose for every constrained chain. `getJoint` and `base` return fresh point snapshots. A solve result is also a fresh value and is not changed by later calls. The solver reuses its internal coordinate buffers, but these snapshot getters allocate.

Pass optional per-call controls as `solve(target, { maxIterations, tolerance })`. The defaults are 24 iterations and `1e-4` coordinate units. The supported iteration range is 1–256. Chains have a fixed topology and support up to 4096 segments. Invalid or unrepresentable poses throw `RangeError` before replacing the stored pose.

## Examples

Build and run the Node example from this package directory:

```sh
corepack pnpm run example
```

To open the Canvas2D pointer/touch example, build the package and run its local-only server:

```sh
corepack pnpm run build
node examples/browser/serve.mjs
```

Then open `http://127.0.0.1:4178/`. The server binds to loopback only. The canvas example draws a three-link arm and solves toward the pointer.

## License

MIT. Copyright (c) 2026 VitProg. See [LICENSE](./LICENSE).
