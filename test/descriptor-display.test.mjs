import test from 'node:test';
import assert from 'node:assert/strict';
import { component, createWorld, numericComponent, F32 } from '../dist/src/index.js';

test('optional descriptor formatters are preserved but never invoked by world operations', () => {
    let calls = 0;
    const Data = component(
        () => {
            return { value: 0 };
        },
        {
            name: 'Data',
            stableId: 'display.data',
            toString: (value) => {
                calls++;

                return String(value.value);
            },
        },
    );
    const Position = numericComponent(
        { x: F32 },
        {
            name: 'Position',
            stableId: 'display.position',
            toString: (value) => {
                return String(value.x);
            },
        },
    );
    const world = createWorld();

    world.types.component(Data)
        .component(Position);
    world.initialize();
    const entity = world.newEntity()
        .set(Data, { value: 3 })
        .set(Position, { x: 2 });

    assert.equal(calls, 0);
    assert.equal(Object.isFrozen(Data), true);
    assert.equal(Data.toString(entity.read(Data)), '3');
    assert.equal(Position.toString(entity.read(Position)), '2');
    world.dispose();
    assert.equal(calls, 1);
});
