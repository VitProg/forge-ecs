import assert from 'node:assert/strict';
import test from 'node:test';
import { createPolygonSet } from '@forge-geometry2d/core';
import { Clipper2WasmEarcutBackend } from '@forge-geometry2d/core/clipper2wasm';
import { DestructionController } from '../dist/src/index.js';

test('stages split atomically, acknowledges fresh identities, and accepts a later child cut', async () => {
    const backend = await Clipper2WasmEarcutBackend.create({ unitsPerUnit: 1000 });
    const world = Symbol('test-world');
    const source = { world, epoch: 0, id: 1, generation: 0 };
    const target = createPolygonSet([{
        outer: [{ x: -5, y: -4 }, { x: 5, y: -4 }, { x: 5, y: 4 }, { x: -5, y: 4 }],
        holes: [],
    }], backend.precision);
    const cutter = createPolygonSet([{
        outer: [{ x: -0.5, y: -5 }, { x: 0.5, y: -5 }, { x: 0.5, y: 5 }, { x: -0.5, y: 5 }],
        holes: [],
    }], backend.precision);
    const controller = new DestructionController(backend, { maxQueuedCuts: 4 });
    controller.registerTarget(source, target);
    assert.equal(controller.queueCut({ sourceGid: source, baseRevision: 0, cutter }).accepted, true);

    const staged = controller.processTick(1, 1);
    const event = staged.events[0];
    assert.equal(event?.type, 'split');
    assert.equal(event?.fragments.length, 2);
    assert.equal(controller.getTarget(source)?.geometry.revision, 0);
    assert.equal(controller.queueCut({ sourceGid: source, baseRevision: 0, cutter }).accepted, false);

    const children = event.fragments.map((_, index) => ({ world, epoch: 0, id: index + 2, generation: 0 }));
    const applied = controller.acknowledgeApply(event, children);
    assert.equal(applied.accepted, true);
    assert.equal(controller.getTarget(source), undefined);
    assert.equal(applied.targets.length, 2);

    const child = applied.targets[0];
    const childCutter = createPolygonSet([{
        outer: [{ x: -10, y: -0.25 }, { x: 10, y: -0.25 }, { x: 10, y: 0.25 }, { x: -10, y: 0.25 }],
        holes: [],
    }], backend.precision);
    assert.equal(controller.queueCut({ sourceGid: child.sourceGid, baseRevision: child.geometry.revision, cutter: childCutter }).accepted, true);
    const childResult = controller.processTick(2, 1);
    assert.equal(childResult.processedTargets, 1);
    assert.equal(childResult.events.length, 1);
    assert.equal(childResult.events[0].baseRevision, 1);
    controller.clear();
});

test('bounds staged applies and leaves further target work deferred until acknowledgement', async () => {
    const backend = await Clipper2WasmEarcutBackend.create({ unitsPerUnit: 1000 });
    const world = Symbol('bounded-world');
    const makeGid = (id) => ({ world, epoch: 0, id, generation: 0 });
    const target = createPolygonSet([{
        outer: [{ x: -5, y: -4 }, { x: 5, y: -4 }, { x: 5, y: 4 }, { x: -5, y: 4 }],
        holes: [],
    }], backend.precision);
    const cutter = createPolygonSet([{
        outer: [{ x: -0.5, y: -5 }, { x: 0.5, y: -5 }, { x: 0.5, y: 5 }, { x: -0.5, y: 5 }],
        holes: [],
    }], backend.precision);
    const controller = new DestructionController(backend, { maxQueuedCuts: 4, maxPendingApplyEvents: 1 });
    const first = makeGid(1);
    const second = makeGid(2);
    controller.registerTarget(first, target);
    controller.registerTarget(second, target);
    controller.queueCut({ sourceGid: first, baseRevision: 0, cutter });
    controller.queueCut({ sourceGid: second, baseRevision: 0, cutter });

    const initial = controller.processTick(1, 2);
    assert.equal(initial.processedTargets, 1);
    assert.equal(initial.deferredTargets, 1);
    assert.equal(initial.pendingApplyEvents, 1);
    const firstEvent = initial.events[0];
    assert.ok(firstEvent);
    assert.equal(controller.processTick(2, 2).processedTargets, 0);

    const firstChildren = [makeGid(3), makeGid(4)];
    assert.equal(controller.acknowledgeApply(firstEvent, firstChildren).accepted, true);
    const next = controller.processTick(3, 2);
    assert.equal(next.processedTargets, 1);
    assert.equal(next.events.at(-1)?.sourceGid.id, second.id);
    assert.equal(next.pendingApplyEvents, 1);
    assert.equal(controller.acknowledgeApply(next.events.at(-1), [makeGid(5), makeGid(6)]).accepted, true);
    controller.clear();
});
