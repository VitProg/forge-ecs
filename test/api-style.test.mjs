import test from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../dist/src/index.js';

test('public API exposes camelCase without PascalCase compatibility aliases', () => {
    for (const name of [
        'CreateWorld',
        'Component',
        'NumericComponent',
        'All',
        'CreateSystem',
    ]) {
        assert.equal(Object.hasOwn(api, name), false);
    }

    const position = api.component(() => {
        return { x: 0 };
    });
    const ecs = api.createWorld();

    ecs.types.component(position);
    ecs.initialize();

    const entity = ecs.newEntity()
        .ensure(position);
    const query = ecs.query(api.all(position));

    assert.equal('NewEntity' in ecs, false);
    assert.equal('Types' in ecs, false);
    assert.equal('For' in query, false);
    assert.equal('ForComponents' in query, false);
    assert.equal('Ref' in entity, false);
    assert.equal('GID' in entity, false);
    assert.equal(entity.ref(position).x, 0);
    assert.equal(entity.gid.id, entity.id);
    ecs.dispose();
});

test('started iterators invalidate even when reset or disposal follows the last yielded entity', () => {
    const ecs = api.createWorld();

    ecs.initialize();
    ecs.newEntity();

    const first = ecs.query()
        .iterate();

    assert.equal(first.next().done, false);
    ecs.reset();
    assert.throws(() => {
        first.next();
    }, /invalidated/);
    ecs.newEntity();

    const second = ecs.query()
        .iterate();

    assert.equal(second.next().done, false);
    ecs.dispose();
    assert.throws(() => {
        second.next();
    }, /disposed/);
});
