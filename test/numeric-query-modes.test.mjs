import test from 'node:test';
import assert from 'node:assert/strict';
import { all, createWorld, I32, numericComponent } from '../dist/src/index.js';

/** Объектные callbacks должны менять те же numeric columns и обновляться после Set. */
for (const mode of [
    'forEach',
    'forEachStable',
    'forEachComponents',
    'forEachStableComponents',
]) {
    test(`numeric ${mode}: object facade writes through, refreshes after Set and releases guards`, () => {
        const P = numericComponent({ value: I32 });
        const V = numericComponent({ value: I32 });
        const w = createWorld();

        w.types.component(P)
            .component(V);
        w.initialize();

        const e = w.newEntity()
            .set(P, { value: 1 })
            .set(V, { value: 2 });
        const q = w.query(all(P, V));
        const visit = (p, v) => {
            p.value += v.value;

            if (mode.includes('Stable')) {
                assert.throws(() => {
                    return e.set(P, { value: 99 });
                }, /stable|structur/i);
            }
        };
        const step = () => {
            return mode === 'forEach' || mode === 'forEachStable'
                ? q[mode]((current) => {
                      return visit(current.ref(P), current.read(V));
                  })
                : q[mode](visit);
        };

        step();
        q.forEachColumns((ids, p) => {
            return assert.equal(p.value[ids[0]], 3);
        });

        const old = e.ref(P);

        e.set(P, { value: 10 });
        assert.throws(() => {
            return old.value;
        }, /stale/i);
        step();
        assert.equal(e.read(P).value, 12);
        assert.throws(() => {
            return q[mode](() => {
                throw Error('numeric callback');
            });
        }, /numeric callback/);
        e.set(P, { value: 20 });
        w.dispose();
    });
}
