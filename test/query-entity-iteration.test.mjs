import test from 'node:test';
import assert from 'node:assert/strict';
import {
    all,
    any,
    component,
    createWorld,
    numericComponent,
    tag,
    F32,
    I32,
} from '../dist/src/index.js';

function createFixture() {
    const position = component(() => {
        return { x: 0 };
    });
    const velocity = component(() => {
        return { speed: 0 };
    });
    const health = component(() => {
        return { value: 0 };
    });
    const paused = tag();
    const ecs = createWorld();

    ecs.types.component(position)
        .component(velocity)
        .component(health)
        .tag(paused);
    ecs.initialize();

    return { ecs, position, velocity, health, paused };
}

test('entity component callbacks refresh snapshot values and omit later matches', () => {
    const { ecs, position, velocity, paused } = createFixture();
    const first = ecs.newEntity()
        .set(position, { x: 1 })
        .set(velocity, { speed: 2 });
    const second = ecs.newEntity()
        .set(position, { x: 3 })
        .set(velocity, { speed: 4 });
    const query = ecs.query(all(position, velocity));
    const visited = [];

    query.forEachEntityComponents((entity, p, v) => {
        visited.push([entity.id, p.x, v.speed]);

        if (p.x === 1) {
            second.set(position, { x: 30 });
            ecs.newEntity()
                .set(position, { x: 5 })
                .set(velocity, { speed: 6 });
            first.setTag(paused);
        }
    });

    assert.deepEqual(visited, [
        [first.id, 1, 2],
        [second.id, 30, 4],
    ]);
    ecs.dispose();
});

test('stable entity callbacks reject structural changes and release guards on throw', () => {
    const { ecs, position, velocity } = createFixture();
    const entity = ecs.newEntity()
        .set(position, { x: 1 })
        .set(velocity, { speed: 2 });
    const query = ecs.query(all(position, velocity));
    let calls = 0;

    assert.throws(() => {
        query.forEachStableEntityComponents((current, p, v) => {
            calls += 1;
            current.delete(velocity);
            void p;
            void v;
        });
    });
    assert.equal(calls, 1);

    assert.throws(() => {
        query.forEachStableEntityComponents(() => {
            calls += 1;

            throw new Error('callback failure');
        });
    }, /callback failure/);

    entity.set(position, { x: 4 });
    assert.equal(entity.ref(position).x, 4);
    ecs.dispose();
});

test('iterators snapshot on first next and recheck entity lifetime and composition', () => {
    const { ecs, position, velocity } = createFixture();
    const first = ecs.newEntity()
        .set(position, { x: 1 })
        .set(velocity, { speed: 1 });
    const second = ecs.newEntity()
        .set(position, { x: 2 })
        .set(velocity, { speed: 2 });
    const query = ecs.query(all(position, velocity));
    const iterator = query.iterate();
    const independent = query.iterate();

    assert.equal(independent.next().value.id, first.id);
    const addedBeforeStart = ecs
        .newEntity()
        .set(position, { x: 3 })
        .set(velocity, { speed: 3 });

    assert.equal(iterator.next().value.id, first.id);
    second.delete(velocity);
    first.destroy();
    const recycled = ecs.newEntity()
        .set(position, { x: 4 })
        .set(velocity, { speed: 4 });

    assert.equal(recycled.id, first.id);
    assert.equal(iterator.next().value.id, addedBeforeStart.id);
    assert.equal(iterator.next().done, true);
    assert.equal(independent.next().done, true);
    ecs.dispose();
});

test('iterateComponents yields a fresh tuple with current mandatory values', () => {
    const { ecs, position, velocity, health, paused } = createFixture();
    const first = ecs.newEntity()
        .set(position, { x: 1 })
        .set(velocity, { speed: 2 })
        .set(health, { value: 3 })
        .setTag(paused);
    const second = ecs.newEntity()
        .set(position, { x: 4 })
        .set(velocity, { speed: 5 })
        .set(health, { value: 6 })
        .setTag(paused);
    const query = ecs.query(all(position, velocity, health), any(paused));
    const tuples = Array.from(query.iterateComponents());

    assert.equal(tuples.length, 2);
    assert.notEqual(tuples[0], tuples[1]);
    assert.equal(tuples[0][0].id, first.id);
    assert.equal(tuples[0][1].x, 1);
    assert.equal(tuples[0][2].speed, 2);
    assert.equal(tuples[0][3].value, 3);
    assert.equal(tuples[1][0].id, second.id);
    assert.deepEqual(Array.from(query.iterate()), [first, second]);
    ecs.dispose();
});

test('tag-only callbacks receive only the Entity argument', () => {
    const marker = tag();
    const ecs = createWorld();

    ecs.types.tag(marker);
    ecs.initialize();
    const entity = ecs.newEntity()
        .setTag(marker);
    let visited;

    ecs.query(all(marker))
        .forEachEntityComponents((current) => {
            visited = current;
        });

    assert.equal(visited, entity);
    ecs.dispose();
});

test('numeric component callbacks and iterators expose numeric records', () => {
    const position = numericComponent({ x: F32, count: I32 });
    const speed = numericComponent({ value: F32 });
    const ecs = createWorld();

    ecs.types.component(position)
        .component(speed);
    ecs.initialize();
    const entity = ecs
        .newEntity()
        .set(position, { x: 1, count: 2 })
        .set(speed, { value: 3 });

    ecs.query(all(position, speed))
        .forEachEntityComponents((current, p, v) => {
            assert.equal(current.id, entity.id);
            p.x += v.value;
            p.count += 1;
        });

    const result = Array.from(
        ecs.query(all(position))
            .iterateComponents(),
    )[0];

    assert.equal(result[1].x, 4);
    assert.equal(result[1].count, 3);
    ecs.dispose();
});

test('one-, three-, and four-component callbacks work in both modes', () => {
    const first = component(() => {
        return { first: 1 };
    });
    const second = component(() => {
        return { second: 2 };
    });
    const third = component(() => {
        return { third: 3 };
    });
    const fourth = component(() => {
        return { fourth: 4 };
    });
    const marker = tag();
    const ecs = createWorld();

    ecs.types.component(first)
        .component(second)
        .component(third)
        .component(fourth)
        .tag(marker);
    ecs.initialize();

    const entity = ecs.newEntity()
        .set(first, { first: 10 })
        .set(second, { second: 20 })
        .set(third, { third: 30 })
        .set(fourth, { fourth: 40 })
        .setTag(marker);
    const one = ecs.query(all(marker));
    const three = ecs.query(all(first, second, third));
    const four = ecs.query(all(first, second, third, fourth));
    const visited = [];

    one.forEachEntityComponents((current) => {
        visited.push(['one', current.id]);
    });
    one.forEachStableEntityComponents((current) => {
        visited.push(['stable-one', current.id]);
    });
    three.forEachEntityComponents((current, a, b, c) => {
        visited.push(['three', current.id, a.first, b.second, c.third]);
    });
    three.forEachStableEntityComponents((current, a, b, c) => {
        visited.push(['stable-three', current.id, a.first, b.second, c.third]);
    });
    four.forEachEntityComponents((current, a, b, c, d) => {
        visited.push(['four', current.id, a.first, b.second, c.third, d.fourth]);
    });
    four.forEachStableEntityComponents((current, a, b, c, d) => {
        visited.push(['stable-four', current.id, a.first, b.second, c.third, d.fourth]);
    });

    assert.deepEqual(visited, [
        ['one', entity.id],
        ['stable-one', entity.id],
        ['three', entity.id, 10, 20, 30],
        ['stable-three', entity.id, 10, 20, 30],
        ['four', entity.id, 10, 20, 30, 40],
        ['stable-four', entity.id, 10, 20, 30, 40],
    ]);
    ecs.dispose();
});

test('where is evaluated once per starting candidate immediately before yield', () => {
    const position = component(() => {
        return { x: 0 };
    });
    const ecs = createWorld();

    ecs.types.component(position);
    ecs.initialize();

    const first = ecs.newEntity()
        .set(position, { x: 1 });
    const second = ecs.newEntity()
        .set(position, { x: 2 });
    let predicateCalls = 0;
    const iterator = ecs.query(all(position))
        .where((entity) => {
            predicateCalls += 1;

            return entity.ref(position).x > 0;
        })
        .iterate();

    assert.equal(iterator.next().value, first);
    assert.equal(predicateCalls, 1);

    second.set(position, { x: 22 });
    assert.equal(iterator.next().value, second);
    assert.equal(predicateCalls, 2);
    assert.equal(iterator.next().done, true);
    assert.equal(predicateCalls, 2);
    ecs.dispose();
});

test('component iterators read later values fresh, break releases traversal, and load invalidates', () => {
    const { ecs, position, velocity } = createFixture();
    const first = ecs.newEntity()
        .set(position, { x: 1 })
        .set(velocity, { speed: 1 });
    const second = ecs.newEntity()
        .set(position, { x: 2 })
        .set(velocity, { speed: 2 });
    const query = ecs.query(all(position, velocity));
    const iterator = query.iterateComponents();

    assert.equal(iterator.next().value[0], first);
    second.set(position, { x: 20 });
    const nextTuple = iterator.next().value;

    assert.equal(nextTuple[0], second);
    assert.equal(nextTuple[1].x, 20);

    for (const entity of query) {
        assert.ok(entity.isAlive);

        break;
    }

    first.delete(velocity);
    assert.equal(first.has(velocity), false);

    const marker = tag();
    const loadWorld = createWorld();

    loadWorld.types.tag(marker);
    loadWorld.initialize();
    loadWorld.newEntity()
        .setTag(marker);
    const snapshot = loadWorld.save();
    const loadQuery = loadWorld.query(all(marker));
    const started = loadQuery.iterate();

    assert.equal(started.next().done, false);
    loadWorld.load(snapshot);
    assert.throws(() => {
        started.next();
    }, /invalidated/);

    loadWorld.dispose();
    ecs.dispose();
});
