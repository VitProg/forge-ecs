import test from 'node:test';
import assert from 'node:assert/strict';
import { component, event, multiComponent, resource } from '../dist/src/descriptors.js';
import { all, createWorld } from '../dist/src/world.js';

test('removed Multi views remain stale after reattaching the same descriptor', () => {
    const hits = multiComponent(() => {
        return { damage: 0 };
    });
    const world = createWorld();

    world.types.multi(hits);
    world.initialize();

    const entity = world.newEntity();
    const old = entity.multi(hits);

    old.add({ damage: 1 });
    entity.delete(hits);

    const current = entity.multi(hits);

    current.add({ damage: 2 });
    assert.throws(() => {
        return old.add({ damage: 3 });
    }, /removed|stale|invalid/i);
    assert.throws(() => {
        return old.get(0);
    }, /removed|stale|invalid/i);
    assert.equal(current.length, 1);
    world.dispose();
});

test('Save does not call component factories to discover schema', () => {
    let created = 0;
    const value = component(
        () => {
            created++;

            return { value: 0 };
        },
        { stableId: 'value' },
    );
    const world = createWorld();

    world.types.component(value);
    world.initialize();
    world.newEntity()
        .add(value);

    const baseline = created;
    const snapshot = world.save();

    assert.equal(
        created,
        baseline,
        'snapshot must not create an untracked component instance',
    );
    world.load(snapshot);
    assert.equal(
        created,
        baseline,
        'validation must not create an untracked component instance',
    );
    world.dispose();
});

test('Dispose during a query is rejected before teardown so later safe-point disposal still cleans resources', () => {
    let disposed = 0;
    const handle = component(
        () => {
            return { handle: 1 };
        },
        {
            onDelete: () => {
                return disposed++;
            },
        },
    );
    const world = createWorld();

    world.types.component(handle);
    world.initialize();
    world.newEntity()
        .add(handle);
    assert.throws(() => {
        return (
            world.query(all(handle))
                .forEach(() => {
                    return world.dispose();
                })
        );
    });
    world.dispose();
    assert.equal(
        disposed,
        1,
        'unsafe Dispose must not mark the world disposed before resources are closed',
    );
});

test('snapshot generation limits reject unsafe counters and retire exhausted uint32 slots', () => {
    const value = component(
        () => {
            return { value: 0 };
        },
        { stableId: 'counter-value' },
    );
    const world = createWorld();

    world.types.component(value);
    world.initialize();

    const entity = world.newEntity();

    entity.add(value);

    const raw = JSON.parse(world.save());

    raw.generations[entity.id] = Number.MAX_SAFE_INTEGER;
    raw.entities[0].generation = Number.MAX_SAFE_INTEGER;
    assert.throws(() => {
        return world.load(JSON.stringify(raw));
    }, /generation|entity|snapshot/i);
    assert.equal(
        entity.isAlive,
        true,
        'invalid generation must be rejected before old world cleanup',
    );

    raw.generations[entity.id] = 0xfffffffe;
    raw.entities[0].generation = 0xfffffffe;
    world.load(JSON.stringify(raw));

    let restored;

    world.query(all(value))
        .forEach((value) => {
            restored = value;
        });

    const stale = restored.gid;
    const exhaustedId = restored.id;

    restored.destroy();

    const next = world.newEntity();

    assert.notEqual(
        next.id,
        exhaustedId,
        'exhausted generation must retire rather than reuse the slot',
    );
    assert.equal(world.isAlive(stale), false);

    const after = JSON.parse(world.save());

    assert.equal(after.generations[exhaustedId], 0xffffffff);
    world.load(JSON.stringify(after));
    assert.notEqual(
        world.newEntity().id,
        exhaustedId,
        'retired slots stay retired after save/load',
    );
    world.dispose();
});

/** Все разрушительные операции должны отклоняться до изменения lifetime и native ownership. */
function assertUnsafeOperationsRejected(world, snapshot) {
    assert.throws(
        () => {
            return world.load(snapshot);
        },
        /safe point/i,
        'Load requires a safe point',
    );
    assert.throws(
        () => {
            return world.reset();
        },
        /safe point/i,
        'Reset requires a safe point',
    );
    assert.throws(
        () => {
            return world.dispose();
        },
        /safe point/i,
        'Dispose requires a safe point',
    );
}

/** Реальный lifecycle-счётчик подтверждает отсутствие раннего/double cleanup после rejected operations. */
function auditFixture() {
    const world = createWorld();
    const counters = { created: 0, deleted: 0 };
    const handle = component(
        () => {
            return { value: 1 };
        },
        {
            stableId: 'safe-point-handle',
            onAdd: () => {
                return counters.created++;
            },
            onDelete: () => {
                return counters.deleted++;
            },
        },
    );

    world.types.component(handle);

    return { world, counters, handle };
}

/** Проверяет продолжение работы после ошибок и ровно одно освобождение настоящего handle. */
function finishAudit(fixture, entity) {
    const { world, counters, handle } = fixture;

    assert.equal(entity.isAlive, true);
    assert.equal(counters.created, 1);
    assert.equal(
        counters.deleted,
        0,
        'rejected operations must not start native cleanup',
    );
    entity.ref(handle).value++;
    assert.equal(entity.read(handle).value, 2);

    const extra = world.newEntity();

    extra.destroy();
    world.dispose();
    world.dispose();
    assert.equal(
        counters.deleted,
        1,
        'normal safe-point Dispose must free the handle exactly once',
    );
}

for (const direct of [false, true]) {
    test(`safe point rejects Load/Reset/Dispose from ${direct ? 'direct Systems.Update' : 'World.Update'} callback`, () => {
        const fixture = auditFixture();
        const { world, handle } = fixture;
        let snapshot;
        let calls = 0;

        world.systems.addUpdate(() => {
            calls++;
            assertUnsafeOperationsRejected(world, snapshot);
        });
        world.initialize();

        const entity = world.newEntity();

        entity.add(handle);
        snapshot = world.save();

        const update = () => {
            return direct ? world.systems.update(0.016) : world.update(0.016);
        };

        update();
        update();
        assert.equal(
            calls,
            2,
            'system must remain operational after rejected unsafe operations',
        );
        assert.equal(world.systems.isExecuting, false);
        finishAudit(fixture, entity);
    });
}

for (const disposeReceiver of [false, true]) {
    test(`safe point rejects Load/Reset/Dispose from external event callback${disposeReceiver ? ' after receiver.Dispose' : ''}`, () => {
        const fixture = auditFixture();
        const { world, handle } = fixture;

        world.initialize();

        const entity = world.newEntity();

        entity.add(handle);

        const snapshot = world.save();
        const signal = event();
        const receiver = world.registerEventReceiver(signal);

        world.sendEvent(signal, 1);
        receiver.forEach(() => {
            if (disposeReceiver) {
                receiver.dispose();
            }

            assert.equal(world.events.isReading, true);
            assertUnsafeOperationsRejected(world, snapshot);
        });
        assert.equal(world.events.isReading, false);

        const next = world.registerEventReceiver(signal);

        world.sendEvent(signal, 2);

        let received = 0;

        next.forEach((event) => {
            received += event.value;
        });
        assert.equal(
            received,
            2,
            'event bus must remain operational after rejected unsafe operations',
        );
        finishAudit(fixture, entity);
        assert.equal(receiver.isDisposed, true);
        assert.equal(next.isDisposed, true);
    });
}

for (const hook of ['onAdd', 'onDelete']) {
    test(`safe point rejects Load/Reset/Dispose from component ${hook}`, () => {
        const fixture = auditFixture();
        const { world, handle } = fixture;
        let snapshot;
        let invoked = false;
        const guarded = component(
            () => {
                return { value: 1 };
            },
            {
                [hook]: () => {
                    if (invoked) {
                        return;
                    }

                    assertUnsafeOperationsRejected(world, snapshot);
                    invoked = true;
                },
            },
        );

        world.types.component(guarded);
        world.initialize();

        const entity = world.newEntity();

        entity.add(handle);
        snapshot = world.save();
        entity.add(guarded);

        if (hook === 'onDelete') {
            entity.delete(guarded);
        }

        assert.equal(invoked, true);
        finishAudit(fixture, entity);
    });
}

for (const hook of ['factory', 'clone', 'onAdd', 'onDelete']) {
    test(`safe point rejects Load/Reset/Dispose from Multi ${hook}`, () => {
        const fixture = auditFixture();
        const { world, handle } = fixture;
        let snapshot;
        let invoked = false;
        const guarded = () => {
            if (invoked) {
                return;
            }

            assertUnsafeOperationsRejected(world, snapshot);
            invoked = true;
        };
        const hits = multiComponent(
            () => {
                if (hook === 'factory') {
                    guarded();
                }

                return { value: 1 };
            },
            {
                clone: (value) => {
                    if (hook === 'clone') {
                        guarded();
                    }

                    return { ...value };
                },
                onAdd: () => {
                    if (hook === 'onAdd') {
                        guarded();
                    }
                },
                onDelete: () => {
                    if (hook === 'onDelete') {
                        guarded();
                    }
                },
            },
        );

        world.types.multi(hits);
        world.initialize();

        const entity = world.newEntity();

        entity.add(handle);
        snapshot = world.save();

        const hitEntries = entity.multi(hits);

        if (hook === 'factory') {
            hitEntries.add();
        } else {
            hitEntries.add({ value: 1 });
        }

        if (hook === 'onDelete') {
            hitEntries.clear();
        }

        assert.equal(invoked, true);
        finishAudit(fixture, entity);
    });
}

for (const operation of ['Add', 'Set', 'Multi.Add', 'SetResource']) {
    test(`failed ${operation} onAdd rolls back native allocation after an uncaught safe-point error`, () => {
        const fixture = auditFixture();
        const { world, handle } = fixture;
        let armed = false;
        let allocated = 0;
        let added = 0;
        let deleted = 0;
        const lifecycle = {
            onAdd: () => {
                allocated++;
                added++;

                if (armed) {
                    world.reset();
                }
            },
            onDelete: () => {
                allocated--;
                deleted++;
            },
        };
        const guarded = component(() => {
            return { value: 1 };
        }, lifecycle);
        const hits = multiComponent(() => {
            return { value: 1 };
        }, lifecycle);
        const service = resource(lifecycle);

        world.types.component(guarded)
            .multi(hits);
        world.initialize();

        const entity = world.newEntity();

        entity.add(handle);

        if (operation === 'Set') {
            entity.add(guarded);
        }

        armed = true;

        const execute = () => {
            if (operation === 'Add') {
                entity.add(guarded);
            } else if (operation === 'Set') {
                entity.set(guarded, { value: 2 });
            } else if (operation === 'Multi.Add') {
                entity.multi(hits)
                    .add({ value: 1 });
            } else {
                world.setResource(service, { value: 1 });
            }
        };

        assert.throws(execute, /safe point/i);
        assert.equal(
            allocated,
            0,
            'partially started onAdd must roll back its native ownership',
        );
        assert.equal(deleted, added, 'every started ownership must be closed once');

        if (operation === 'Multi.Add') {
            assert.equal(entity.multi(hits).length, 0);
        } else if (operation === 'SetResource') {
            assert.equal(world.tryGetResource(service), undefined);
        } else {
            assert.equal(entity.has(guarded), false);
        }

        armed = false;
        execute();
        assert.equal(
            allocated,
            1,
            'normal mutations must work after failed onAdd rollback',
        );
        finishAudit(fixture, entity);
        assert.equal(allocated, 0);
        assert.equal(deleted, added, 'Dispose must not re-clean the failed value');
    });
}

for (const operation of ['Add', 'Multi.Add', 'SetResource']) {
    test(`${operation} aggregates onAdd and rollback errors without losing other cleanup`, () => {
        const fixture = auditFixture();
        const { world, handle } = fixture;
        let allocated = 0;
        let deleted = 0;
        const lifecycle = {
            onAdd: () => {
                allocated++;

                throw new Error('audit add failed');
            },
            onDelete: () => {
                allocated--;
                deleted++;

                throw new Error('audit rollback failed');
            },
        };
        const guarded = component(() => {
            return { value: 1 };
        }, lifecycle);
        const hits = multiComponent(() => {
            return { value: 1 };
        }, lifecycle);
        const service = resource(lifecycle);

        world.types.component(guarded)
            .multi(hits);
        world.initialize();

        const entity = world.newEntity();

        entity.add(handle);
        assert.throws(
            () => {
                if (operation === 'Add') {
                    entity.add(guarded);
                } else if (operation === 'Multi.Add') {
                    entity.multi(hits)
                        .add({ value: 1 });
                } else {
                    world.setResource(service, { value: 1 });
                }
            },
            (error) => {
                assert.ok(error instanceof AggregateError);
                assert.equal(error.errors.length, 2);
                assert.equal(error.errors[0].message, 'audit add failed');
                assert.equal(error.errors[1].message, 'audit rollback failed');

                return true;
            },
        );
        assert.equal(allocated, 0);
        assert.equal(deleted, 1);
        finishAudit(fixture, entity);
        assert.equal(
            deleted,
            1,
            'rollback failure must not retain an already closed value for teardown',
        );
    });
}
