import { createPolygonSet } from '@forge-geometry2d/core';
import { DestructionController } from '../dist/src/index.js';

const backendModule = await import('@forge-geometry2d/core/clipper2wasm');
const backend = await backendModule.Clipper2WasmEarcutBackend.create({ unitsPerUnit: 1000 });
const world = Symbol('headless-example-world');
const sourceGid = Object.freeze({ world, epoch: 0, id: 1, generation: 0 });
const target = createPolygonSet([{
    outer: [{ x: -5, y: -4 }, { x: 5, y: -4 }, { x: 5, y: 4 }, { x: -5, y: 4 }],
    holes: [],
}], backend.precision);
const cutter = createPolygonSet([{
    outer: [{ x: -0.5, y: -5 }, { x: 0.5, y: -5 }, { x: 0.5, y: 5 }, { x: -0.5, y: 5 }],
    holes: [],
}], backend.precision);
const service = new DestructionController(backend);
service.registerTarget(sourceGid, target);
service.queueCut({ sourceGid, baseRevision: 0, cutter });

const prepared = service.processTick(1, 1);
const event = prepared.events[0];
if (!event || event.type !== 'split') throw new Error('Expected the vertical cutter to split the target');

// The host would create child entities and replace their physics/render data here.
const fragmentGids = event.fragments.map((_, index) => Object.freeze({
    world,
    epoch: 0,
    id: index + 2,
    generation: 0,
}));
const committed = service.acknowledgeApply(event, fragmentGids);
if (!committed.accepted) throw new Error(`Commit failed: ${committed.reason}`);

console.log(`staged ${event.type}: ${event.fragments.length} fragments at revision ${event.revision}`);
console.log(`committed target registrations: ${committed.targets.length}`);
