import test from 'node:test';
import assert from 'node:assert/strict';
import {
    all,
    none,
    component,
    createWorld,
    event,
    flatCodec,
    multiComponent,
    relation,
    resource,
    tag,
    numericComponent,
    F32,
    I32,
} from '../dist/src/index.js';

/** One suite checks both the legacy Entity API and direct typed component callbacks. */
for (const mode of ['forEach', 'forEachComponents']) {
    test(`${mode}: cached outer snapshot survives nested same-query rebuild and structural changes`, () => {
        const P = component(() => {
            return { value: 0 };
        });
        const V = component(() => {
            return { speed: 1 };
        });
        const dead = tag();
        const w = createWorld();

        w.types.component(P)
            .component(V)
            .tag(dead);
        w.initialize();

        const entities = Array.from({ length: 5 }, (_, value) => {
            return (
                w
                    .newEntity()
                    .set(P, { value })
                    .set(V, { speed: 1 })
            );
        });
        const query = w.query(all(P, V), none(dead));

        query.forEach(() => {
            // Дополнительных действий не требуется.
        });
        // Прогреваем cache, затем меняем его в nested проходе.
        const oldReplacement = entities[4].ref(P);
        const seen = [];
        const nested = [];
        const visit = (p) => {
            seen.push(p.value);

            if (p.value !== 0) {
                return;
            }

            const recycledId = entities[1].id;

            entities[1].destroy();

            const replacement = w.newEntity()
                .set(P, { value: 11 })
                .set(V, { speed: 1 });

            assert.equal(replacement.id, recycledId);
            entities[2].delete(V);
            entities[3].setTag(dead);
            entities[4].set(P, { value: 40 });
            w.newEntity()
                .set(P, { value: 55 })
                .set(V, { speed: 1 });
            query.forEachComponents((value) => {
                return nested.push(value.value);
            });
        };

        if (mode === 'forEach') {
            query.forEach((entity) => {
                return visit(entity.ref(P));
            });
        } else {
            query.forEachComponents(visit);
        }

        assert.deepEqual(seen, [0, 40]);
        assert.deepEqual(
            nested.sort((a, b) => {
                return a - b;
            }),
            [0, 11, 40, 55],
        );
        assert.equal(oldReplacement.value, 4);

        const current = [];

        query.forEachComponents((value) => {
            return current.push(value.value);
        });
        assert.deepEqual(
            current.sort((a, b) => {
                return a - b;
            }),
            [0, 11, 40, 55],
        );
        w.dispose();
    });
}

test('newly matching entities stay out of an already started cached snapshot', () => {
    const P = component(() => {
        return { value: 0 };
    });
    const dead = tag();
    const w = createWorld();

    w.types.component(P)
        .tag(dead);
    w.initialize();
    w.newEntity()
        .set(P, { value: 0 });
    w.newEntity()
        .set(P, { value: 1 });

    const excluded = w.newEntity()
        .set(P, { value: 2 })
        .setTag(dead);
    const query = w.query(all(P), none(dead));

    query.forEach(() => {
        // Дополнительных действий не требуется.
    });

    const outer = [];
    const nested = [];

    query.forEachComponents((p) => {
        outer.push(p.value);

        if (p.value === 0) {
            excluded.delete(dead);
            query.forEachComponents((value) => {
                return nested.push(value.value);
            });
        }
    });
    assert.deepEqual(outer, [0, 1]);
    assert.deepEqual(nested, [0, 1, 2]);
    w.dispose();
});

test('cached component refs are refreshed after Set and nested unchanged passes keep independent cursors', () => {
    const P = component(() => {
        return { value: 0 };
    });
    const w = createWorld();

    w.types.component(P);
    w.initialize();

    const entities = [
        w
            .newEntity()
            .set(P, { value: 1 }),
        w
            .newEntity()
            .set(P, { value: 2 }),
    ];
    const query = w.query(all(P));

    query.forEachComponents((p) => {
        return assert(p.value > 0);
    });
    entities[0].set(P, { value: 10 });

    let outer = 0;
    let nested = 0;

    query.forEachComponents((p) => {
        outer += p.value;
        query.forEachComponents((value) => {
            return (nested += value.value);
        });
    });
    assert.equal(outer, 12);
    assert.equal(nested, 24);
    w.dispose();
});

test('ForComponents exposes only All components in declaration order, while None-only has zero arguments', () => {
    const P = component(() => {
        return { position: 7 };
    });
    const V = component(() => {
        return { speed: 3 };
    });
    const active = tag();
    const hit = multiComponent(() => {
        return { radius: 0 };
    });
    const owner = relation();
    const w = createWorld();

    w.types.component(P)
        .component(V)
        .tag(active)
        .multi(hit)
        .relation(owner);
    w.initialize();

    const target = w.newEntity();
    const e = w
        .newEntity()
        .set(P, { position: 7 })
        .set(V, { speed: 3 })
        .setTag(active)
        .link(owner, target);

    e.multi(hit);

    const query = w.query(all(active, hit, P, owner), all(V));
    let count = 0;

    query.forEachComponents((...args) => {
        count++;
        assert.equal(args.length, 2);
        assert.equal(args[0].position, 7);
        assert.equal(args[1].speed, 3);
    });
    assert.equal(count, 1);

    let zeroArgs = 0;

    w.query(none(active))
        .forEachComponents((...args) => {
            assert.equal(args.length, 0);
            zeroArgs++;
        });
    assert.equal(zeroArgs, 1);
    w.dispose();
});

/** Все перечисленные операции меняют composition либо явно запрашивают structural mutation. */
function forbiddenOperations(w, e, target, P, dead, hit, owner, snapshot) {
    return [
        () => {
            return w.newEntity();
        },
        () => {
            return e.destroy();
        },
        () => {
            return e.add(P);
        },
        () => {
            return e.ensure(P);
        },
        () => {
            return e.set(P, { value: 99 });
        },
        () => {
            return e.delete(P);
        },
        () => {
            return e.setTag(dead);
        },
        () => {
            return e.delete(dead);
        },
        () => {
            return e.multi(hit);
        },
        () => {
            return e.link(owner, target);
        },
        () => {
            return e.unlink(owner);
        },
        () => {
            return w.types.tag(tag());
        },
        () => {
            return w.reset();
        },
        () => {
            return w.load(snapshot);
        },
        () => {
            return w.dispose();
        },
    ];
}

for (const mode of ['forEachStable', 'forEachStableComponents']) {
    test(`${mode}: structural calls reject before hooks; field/event/resource operations remain usable`, () => {
        let adds = 0;
        let removes = 0;
        const P = component(
            () => {
                return { value: 1 };
            },
            {
                stableId: 'stable-value',
                onAdd: () => {
                    return adds++;
                },
                onDelete: () => {
                    return removes++;
                },
            },
        );
        const dead = tag();
        const hit = multiComponent(() => {
            return { amount: 0 };
        });
        const owner = relation();
        const tick = event();
        const counter = resource();
        const w = createWorld();

        w.types.component(P)
            .tag(dead)
            .multi(hit)
            .relation(owner);
        w.initialize();

        const e = w.newEntity();

        e.add(P);

        const target = w.newEntity();
        const snapshot = w.save();
        const query = w.query(all(P));
        const receiver = w.registerEventReceiver(tick);
        const visit = () => {
            for (const operation of forbiddenOperations(
                w,
                e,
                target,
                P,
                dead,
                hit,
                owner,
                snapshot,
            )) {
                assert.throws(operation, /stable|structur|locked|safe point/i);
            }

            assert.equal(adds, 1);
            assert.equal(removes, 0);
            assert.equal(w.entityCount, 2);
            e.ref(P).value++;
            assert.equal(e.read(P).value, 2);
            w.sendEvent(tick, 2);
            w.setResource(counter, { value: 2 });

            let nested = 0;

            query.forEach((entity) => {
                nested += entity.read(P).value;
            });
            query.forEachStableComponents((p) => {
                nested += p.value;
            });
            assert.equal(nested, 4);
        };

        query[mode](visit);
        assert.equal(w.getResource(counter).value, 2);

        const events = [];

        receiver.forEach((event) => {
            return events.push(event.value);
        });
        assert.deepEqual(events, [2]);
        e.setTag(dead);
        e.delete(dead); // finally снял guard и structural calls снова разрешены.
        assert.throws(() => {
            return query[mode](() => {
                throw Error('callback');
            });
        }, /callback/);
        e.set(P, { value: 5 });
        assert.equal(e.read(P).value, 5);
        w.dispose();
        assert.equal(adds, 2);
        assert.equal(removes, 2);
    });
}

test('lazy GID keeps the old generation and epoch when first observed after destroy/reset', () => {
    const P = component(() => {
        return { value: 0 };
    });
    const w = createWorld();

    w.types.component(P);
    w.initialize();

    const old = w.newEntity()
        .set(P, { value: 1 });
    const id = old.id;

    old.destroy();

    const replacement = w.newEntity()
        .set(P, { value: 2 });

    assert.equal(replacement.id, id);

    const delayedGid = old.gid;

    assert(Object.isFrozen(delayedGid));
    assert.equal(old.gid, delayedGid);
    assert.equal(w.isAlive(delayedGid), false);
    assert.equal(w.resolve(delayedGid), undefined);
    assert.throws(() => {
        return old.ref(P);
    });
    assert.equal(replacement.read(P).value, 2);

    const beforeReset = w.newEntity()
        .set(P, { value: 3 });

    w.reset();
    w.newEntity()
        .set(P, { value: 4 });
    w.newEntity()
        .set(P, { value: 5 });
    assert.equal(w.isAlive(beforeReset.gid), false);
    assert.throws(() => {
        return beforeReset.ref(P);
    });
    w.dispose();
});

test('an existing Query refreshes object stores and wrappers after Reset and Load', () => {
    const P = component(
        () => {
            return { value: 0 };
        },
        { stableId: 'query-reset', codec: flatCodec({ value: 0 }) },
    );
    const w = createWorld();

    w.types.component(P);
    w.initialize();

    const original = w.newEntity()
        .set(P, { value: 7 });
    const query = w.query(all(P));
    const json = w.save();

    query.forEachComponents((p) => {
        return assert.equal(p.value, 7);
    });
    w.reset();
    w.newEntity()
        .set(P, { value: 11 });
    query.forEachComponents((p) => {
        assert.equal(p.value, 11);
        p.value++;
    });
    w.load(json);
    assert.equal(original.isAlive, false);

    const seen = [];

    query.forEachComponents((p) => {
        return seen.push(p.value);
    });
    assert.deepEqual(seen, [7]);
    query.forEachStableComponents((p) => {
        return p.value++;
    });
    query.forEach((entity) => {
        return assert.equal(entity.read(P).value, 8);
    });
    w.dispose();
});

test('ForColumns has exact active IDs, typed columns, growth refresh and cached load refresh', () => {
    const P = numericComponent({ x: F32, count: I32 }, { stableId: 'column-position' });
    const V = numericComponent({ dx: F32 }, { stableId: 'column-velocity' });
    const dead = tag({ stableId: 'column-dead' });
    const w = createWorld();

    w.types.component(P)
        .component(V)
        .tag(dead);
    w.initialize();

    const first = w.newEntity()
        .set(P, { x: 1, count: 10 })
        .set(V, { dx: 2 });
    const excluded = w
        .newEntity()
        .set(P, { x: 99, count: 99 })
        .set(V, { dx: 1 })
        .setTag(dead);
    const query = w.query(all(P, V), none(dead));
    const update = (ids, position, velocity) => {
        assert(ids instanceof Uint32Array);
        assert(position.x instanceof Float32Array);
        assert(position.count instanceof Int32Array);
        assert(velocity.dx instanceof Float32Array);

        for (const id of ids) {
            position.x[id] += velocity.dx[id];
            position.count[id]++;
        }
    };

    query.forEachColumns(update);
    assert.equal(first.ref(P).x, 3);
    assert.equal(first.ref(P).count, 11);
    assert.equal(excluded.ref(P).x, 99);

    for (let i = 0; i < 600; i++) {
        w.newEntity();
    }

    const distant = w.newEntity()
        .set(P, { x: 4, count: 20 })
        .set(V, { dx: 3 });

    query.forEachColumns(update);
    assert.equal(first.ref(P).x, 5);
    assert.equal(distant.ref(P).x, 7);

    const json = w.save();
    const staleView = first.ref(P);

    w.load(json);
    assert.throws(() => {
        return staleView.x;
    }, /stale|invalid|removed/i);
    query.forEachColumns(update);

    const values = [];

    query.forEachComponents((p) => {
        return values.push(p.x);
    });
    assert.deepEqual(values, [7, 10]);
    w.dispose();
});

test('ForColumns structural guard is held for the whole callback and unwinds after errors', () => {
    let removed = 0;
    const P = numericComponent(
        { value: I32 },
        {
            onDelete: () => {
                return removed++;
            },
        },
    );
    const w = createWorld();

    w.types.component(P);
    w.initialize();

    const e = w.newEntity()
        .set(P, { value: 1 });
    const query = w.query(all(P));

    query.forEachColumns((ids, p) => {
        assert.deepEqual([...ids], [e.id]);
        assert.throws(() => {
            return e.set(P, { value: 8 });
        }, /stable|structur|locked/i);
        assert.throws(() => {
            return e.destroy();
        }, /stable|structur|locked/i);
        assert.equal(removed, 0);
        p.value[e.id] = 3;
        query.forEachStableComponents((value) => {
            return assert.equal(value.value, 3);
        });
    });
    assert.throws(() => {
        return query.forEachColumns(() => {
            throw Error('column callback');
        });
    }, /column callback/);
    e.set(P, { value: 5 });
    assert.equal(e.read(P).value, 5);
    w.dispose();
    assert.equal(removed, 2);
});

test('ForColumns rejects object component and empty component selections at runtime', () => {
    const P = component(() => {
        return { value: 0 };
    });
    const dead = tag();
    const w = createWorld();

    w.types.component(P)
        .tag(dead);
    w.initialize();
    w.newEntity()
        .add(P);
    assert.throws(() => {
        return (
            w
                .query(all(P))
                .forEachColumns(() => {
                    // Дополнительных действий не требуется.
                })
        );
    }, /numeric|column/i);
    assert.throws(() => {
        return (
            w
                .query(none(dead))
                .forEachColumns(() => {
                    // Дополнительных действий не требуется.
                })
        );
    }, /numeric|column|empty/i);
    w.dispose();
});

test('Ensure returns the same entity, invokes hooks once and preserves existing values', () => {
    let adds = 0;
    let removes = 0;
    const P = component(
        () => {
            return { value: 7 };
        },
        {
            onAdd: () => {
                return adds++;
            },
            onDelete: () => {
                return removes++;
            },
        },
    );
    const N = numericComponent({ count: I32 });
    const w = createWorld();

    w.types.component(P)
        .component(N);
    w.initialize();

    const e = w.newEntity();

    assert.equal(
        e
            .ensure(P)
            .ensure(N),
        e,
    );
    assert.equal(e.read(P).value, 7);
    assert.equal(e.read(N).count, 0);
    e.ref(P).value = 9;
    e.ref(N).count = 11;
    e.ensure(P)
        .ensure(N);
    assert.equal(adds, 1);
    assert.equal(e.read(P).value, 9);
    assert.equal(e.read(N).count, 11);
    w.dispose();
    assert.equal(removes, 1);
});

test('numeric lifecycle callbacks can read removed values and still invalidate retained Ref views', () => {
    const deleted = [];
    const handle = numericComponent(
        { id: I32 },
        {
            onDelete: (value) => {
                return deleted.push(value.id);
            },
        },
    );
    const w = createWorld();

    w.types.component(handle);
    w.initialize();

    const e = w.newEntity()
        .set(handle, { id: 7 });
    const view = e.ref(handle);

    e.set(handle, { id: 8 });
    assert.deepEqual(deleted, [7]);
    assert.throws(() => {
        return view.id;
    }, /stale|invalid|removed/i);

    const current = e.ref(handle);

    e.delete(handle);
    assert.deepEqual(deleted, [7, 8]);
    assert.throws(() => {
        return current.id;
    }, /stale|invalid|removed/i);
    e.ensure(handle);
    e.ref(handle).id = 9;
    w.dispose();
    assert.deepEqual(deleted, [7, 8, 9]);
});

test('Load invalidates an empty All cache built by cleanup before restoring bare entities', () => {
    let query;
    let duringCleanup = -1;
    const handle = component(
        () => {
            return { value: 1 };
        },
        {
            stableId: 'bare-load-handle',
            onDelete: () => {
                duringCleanup = 0;
                query.forEach(() => {
                    return duringCleanup++;
                });
            },
        },
    );
    const source = createWorld();

    source.types.component(handle);
    source.initialize();
    source.newEntity();

    const bareSnapshot = source.save();

    source.dispose();

    const destination = createWorld();

    destination.types.component(handle);
    destination.initialize();
    destination.newEntity()
        .ensure(handle);
    query = destination.query(all());
    destination.load(bareSnapshot);
    assert.equal(
        duringCleanup,
        0,
        'cleanup observes no old entities and caches that empty selection',
    );
    assert.equal(destination.entityCount, 1);

    let entities = 0;
    let dataCallbacks = 0;

    query.forEach((entity) => {
        entities++;
        assert.equal(entity.isAlive, true);
        assert.equal(entity.has(handle), false);
    });
    query.forEachComponents((...data) => {
        dataCallbacks++;
        assert.equal(data.length, 0);
    });
    assert.equal(entities, 1, 'cached All must include the newly restored bare entity');
    assert.equal(dataCallbacks, 1);
    destination.dispose();
});
