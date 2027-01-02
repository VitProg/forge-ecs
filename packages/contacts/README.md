# @forge-ecs/contacts

Backend-neutral 2D contact lifecycle tracking and circle geometry. The core entry has no ECS, Pixi, or physics-engine dependency.

## Entry points

- `@forge-ecs/contacts` provides `ContactTracker` and pure circle/AABB helpers.
- `@forge-ecs/contacts/geometry-2d` provides the same geometry helpers directly.
- `@forge-ecs/contacts/spatial` provides conservative swept-circle candidates over `@forge-ecs/spatial`.
- `@forge-ecs/contacts/ecs` provides the optional ForgeECS fixed-phase feature.

Install `@forge-ecs/core` to use the ECS entry and `@forge-ecs/spatial` to use the spatial entry. Pixi is not imported by Contacts. The browser example uses the separate `@forge-ecs/pixi` adapter.

## Install

```sh
npm install @forge-ecs/contacts@0.1.0
# Only when using the optional ECS or spatial adapters:
npm install @forge-ecs/core@^0.5.4 @forge-ecs/spatial@^0.2.0
```

## Pair tracker

```ts
import { ContactTracker } from '@forge-ecs/contacts';

const tracker = new ContactTracker({ mode: 'undirected' });
const world = Symbol('simulation');
const a = { world, epoch: 0, id: 2, generation: 0 };
const b = { world, epoch: 0, id: 5, generation: 1 };

tracker.beginFrame(1 / 60);
tracker.submit(a, b, {
    normal: { x: 1, y: 0 },
    point: { x: 4, y: 0 },
    penetration: 0,
});

const result = tracker.endFrame();
if (result.committed) {
    for (const transition of result.events) console.log(transition.type);
}
```

Every complete frame emits one `enter`, `stay`, or `exit` per pair. Undirected pairs deduplicate A/B and B/A. Their normal is canonical A-to-B, and the tracker reverses it when submitted endpoint order is reversed. `mode: 'directed'` makes endpoint order part of the key.

Call `abortFrame()` when collection fails or is incomplete. Aborted frames preserve the last committed active pairs and emit no exits. Event-budget overflow returns `{ committed: false, reason: 'event-overflow' }` without applying any transition. `snapshot(limit)` returns at most `limit` immutable copies. `clear()` drops derived state without creating exits.

`ContactGid` carries the exact `world` symbol, `epoch`, `id`, and `generation`. It is a transport identity DTO, not a live entity reference.

## Geometry

`circlesOverlap`, `circleAabbOverlap`, and `aabbsOverlap` include exact tangency. `sweepCircleCircle(moving, movingDelta, target, targetDelta)` solves relative motion and returns `toi` in `[0, 1]`, a contact point, and an outward normal directed from target toward moving. `ContactGeometry.normal` uses A-to-B direction, so a moving-as-A sweep normal must be negated before submission.

## Spatial broadphase

`collectSweptCircleCandidates(world, spatial, bodies, options)` reuses the existing point-center `SpatialIndex`. Sync the index to every supplied body's starting center before each call. Each body includes its circle radius and linear displacement. `maxTargetRadius` and `maxTargetDisplacement` must bound every participant. The query expands over both trajectories and returns unique unordered candidates. Run `sweepCircleCircle` on those candidates for exact narrowphase. An index query or candidate-budget error throws before a partial list is returned.

## ECS feature

The provider reads the current ECS state and returns one complete narrowphase frame. The executable [`examples/ecs-synthetic.ts`](examples/ecs-synthetic.ts) registers circle components, queries their exact GIDs, computes overlap geometry, and returns `{ complete: true, contacts }`. It wires the provider and receiver like this:

```ts
world.addFeature(createContactsFeature({ order: 20, collect: collectCircleContacts }));
world.systems.addEventReceiver(ContactsTransition, (transition) => {
    console.log(transition.type, transition.a.id, transition.b.id);
});
```

The complete callback, circle narrowphase, and fixed-step invocation are in the runnable example. Install `@forge-ecs/core` when using this adapter.

The provider returns a complete frame containing exact GIDs, contact geometry, optional provided normalized `toi`, and optional explicit exclusions. The last duplicate pair observation supplies both its geometry and TOI. TOI is never inferred from an enter/stay transition and is absent on exits. An incomplete frame publishes nothing and does not age or exit active pairs. Collection errors throw by default. `onError` may return `'abort'` to record bounded diagnostics and retain the prior frame.

Register receivers before the first send. Core receivers use independent cursors. The resource-owned tracker clears when Core's `entityEpoch` changes on reset/load and on feature disposal. Deleted endpoint exclusions retain their GIDs and do not resolve or inspect the removed entity.

The feature only tracks lifecycle transitions. It does not move entities, apply collision response, or implement damage/gameplay rules.

## Examples

- `pnpm --filter @forge-ecs/contacts example` runs the headless tracker and sweep example.
- `pnpm --filter @forge-ecs/contacts example:browser` starts the small Pixi 2D contact scene.
