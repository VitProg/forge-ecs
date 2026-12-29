import {
    all,
    any,
    and,
    or,
    not,
    none,
    component,
    createWorld,
    F32,
    numericComponent,
    relatedTo,
    relation,
    withTarget,
} from '../src/index.js';

const P = component(() => {
    return { x: 0 };
});
const V = component(() => {
    return { speed: 0 };
});
const N = numericComponent({ n: F32 });
const R = relation();
const ecs = createWorld();
const e = ecs.newEntity([P, { x: 1 }], [V, { speed: 2 }]);

e.setMany([P, { x: 3 }], [V, { speed: 4 }]);
// @ts-expect-error The type of the second pair is linked to its descriptor.
e.setMany([P, { x: 3 }], [V, { speed: '4' }]);
// @ts-expect-error NewEntity does not widen the field type from an invalid value.
ecs.newEntity([P, { x: '1' }]);
// @ts-expect-error A required field is missing.
e.setMany([P, {}]);
ecs.query(and(all(P), or(all(V), all(N))))
    .forEachComponents((p) => {
        const x: number = p.x;

        void x;
    });
ecs.query(and(all(P), and(all(V))), not(none(P)))
    .forEachComponents((p, v) => {
        p.x += v.speed;
    });
ecs.query(or(all(P), all(V)))
    // @ts-expect-error Or does not guarantee both components are present.
    .forEachComponents((p: { x: number }) => {
        void p;
    });
ecs.query(any(P, V))
    // @ts-expect-error Any does not pass an optional component as a required callback argument.
    .forEachComponents((p: { x: number }) => {
        void p;
    });
ecs.query(all(N), or(all(P), all(V)))
    .where((entity) => {
        return entity.isAlive;
    })
    .forEachColumns((ids, n) => {
        const column: Float32Array = n.n;

        void ids;
        void column;
    });
// @ts-expect-error Columns are not inferred from an optional Or branch.
ecs.query(or(all(N), all(P)))
    .forEachColumns(() => {
        // No additional action is required.
    });
ecs.query(all(P))
    // @ts-expect-error Where is synchronous and returns boolean.
    .where(async () => {
        return true;
    });
// @ts-expect-error Graph operator requires RelationDef.
ecs.query(relatedTo(P, e));
ecs.query(all(P), withTarget(R, any(V, N)))
    .forEachComponents((p) => {
        p.x++;
    });
ecs.query(all(P))
    .set(P, { x: 2 });
ecs.query(all(P))
    // @ts-expect-error Batch Set preserves the concrete component data type.
    .set(P, { x: '2' });
// @ts-expect-error AddMany does not accept a relation.
e.addMany(R);
// @ts-expect-error SetMany does not accept a relation/value pair.
e.setMany([R, {}]);

const uncertain = Math.random() > 0.5 ? P : V;

// @ts-expect-error A union descriptor must be narrowed before setting a concrete value.
e.setMany([uncertain, { x: 1 }]);
ecs.query()
    // @ts-expect-error Query.Set also rejects a mismatched union pair.
    .set(uncertain, { x: 1 });
