import assert from 'node:assert/strict';
import test from 'node:test';
import { F32, F64, all, createWorld, numericComponent, tag } from '@forge-ecs/core';
import { createSpatialIndex } from '../dist/src/index.js';

function verifyNumericPosition(kind, points, expectedArrayType) {
    const Position = numericComponent({
        x: kind,
        y: kind,
    });
    const Indexed = tag();
    const ecs = createWorld();

    ecs.types
        .component(Position)
        .tag(Indexed);
    ecs.initialize();

    const observedViews = [];
    const spatial = createSpatialIndex(ecs, {
        position: Position,
        readPosition(position) {
            observedViews.push(position);

            return position;
        },
        cellSize: 4,
    });
    const entity = ecs
        .newEntity()
        .set(Position, points.start)
        .setTag(Indexed);
    const readView = entity.read(Position);

    assert.strictEqual(readView, entity.ref(Position));
    assert.equal(readView.x, points.start.x);
    assert.equal(readView.y, points.start.y);

    spatial.updateMany([entity]);
    assert.strictEqual(observedViews[0], readView);
    assert.deepEqual(spatial.queryRadius(points.start, 0, { allTags: [Indexed] }), [
        entity,
    ]);
    assert.equal(spatial.nearest(points.start, 0, { allTags: [Indexed] }), entity);
    assert.equal(spatial.anyInRadius(points.start, 0, { allTags: [Indexed] }), true);

    ecs.query(all(Position))
        .forEachColumns((ids, columns) => {
            assert.equal(ids.length, 1);
            assert.ok(columns.x instanceof expectedArrayType);
            assert.equal(columns.x[entity.id], points.start.x);
        });

    entity.ref(Position).x = points.moved.x;
    entity.ref(Position).y = points.moved.y;
    assert.equal(readView.x, points.moved.x);
    spatial.updateMany([entity]);

    assert.deepEqual(spatial.queryRadius(points.start, 0), []);
    assert.deepEqual(spatial.queryRadius(points.moved, 0, { allTags: [Indexed] }), [
        entity,
    ]);
    assert.equal(spatial.nearest(points.moved, 0, { allTags: [Indexed] }), entity);

    const ensured = ecs
        .newEntity()
        .ensure(Position)
        .setTag(Indexed);

    spatial.update(ensured);
    assert.equal(ensured.read(Position).x, 0);
    assert.deepEqual(spatial.queryRadius({ x: 0, y: 0 }, 0, { allTags: [Indexed] }), [
        ensured,
    ]);

    spatial.clear();
    assert.deepEqual(spatial.queryRadius(points.moved, 0), []);
    spatial.updateMany([entity]);
    assert.deepEqual(spatial.queryRadius(points.moved, 0), [entity]);

    const previousId = entity.id;

    ecs.reset();
    const replacement = ecs
        .newEntity()
        .set(Position, points.afterReset)
        .setTag(Indexed);

    assert.equal(replacement.id, previousId);
    assert.deepEqual(spatial.queryRadius(points.moved, 0), []);
    assert.deepEqual(spatial.queryRadius(points.afterReset, 0), []);
    spatial.update(replacement);
    assert.deepEqual(spatial.queryRadius(points.afterReset, 0, { allTags: [Indexed] }), [
        replacement,
    ]);

    spatial.dispose();
    assert.throws(() => {
        spatial.queryRadius(points.afterReset, 0);
    }, /disposed/);
    ecs.dispose();
}

test('spatial index reads and updates F32 numeric component positions', () => {
    verifyNumericPosition(
        F32,
        {
            start: { x: 8, y: 4 },
            moved: { x: 20, y: 12 },
            afterReset: { x: -8, y: 4 },
        },
        Float32Array,
    );
});

test('spatial index reads and updates F64 numeric component positions', () => {
    verifyNumericPosition(
        F64,
        {
            start: { x: 0.25, y: 0.5 },
            moved: { x: 20.25, y: 12.5 },
            afterReset: { x: -8.25, y: 4.5 },
        },
        Float64Array,
    );
});
