import {
    all,
    none,
    component,
    createWorld,
    multiComponent,
    relation,
    tag,
    numericComponent,
    F32,
    I32,
} from '../src/index.js';

type IsAny<T> = 0 extends 1 & T ? true : false;

const P = component(() => {
    return { x: 0 };
});
const V = component(() => {
    return { speed: 0 };
});
const dead = tag();
const hits = multiComponent(() => {
    return { radius: 0 };
});
const owner = relation();
const ecs = createWorld();

ecs.types.component(P)
    .component(V)
    .tag(dead)
    .multi(hits)
    .relation(owner);
ecs.initialize();

const query = ecs.query(all(P, V), none(dead));

query.forEachComponents((position, velocity) => {
    const typedPosition: { x: number } = position;
    const typedVelocity: { speed: number } = velocity;
    const noAnyPosition: IsAny<typeof position> = false;

    void typedPosition;
    void typedVelocity;
    void noAnyPosition;
    position.x += velocity.speed;
    // @ts-expect-error Known fields are not widened to arbitrary keys.
    position.missing = 1;
    // @ts-expect-error A numeric field remains numeric.
    position.x = '1';
    // @ts-expect-error Components cannot be mixed by shape.
    velocity.x = 1;
});
query.forEachStableComponents((position, velocity) => {
    position.x += velocity.speed;
});
query.forEachStable((entity) => {
    const x: number = entity.ref(P).x;

    void x;
});

const ensuredEntity = ecs.newEntity()
    .ensure(P)
    .ensure(V);
const ensuredPosition: number = ensuredEntity.ref(P).x;

void ensuredPosition;
// @ts-expect-error Ensure accepts a component descriptor, not a string.
ensuredEntity.ensure('P');
// @ts-expect-error Ensure does not accept a tag instead of a component.
ensuredEntity.ensure(dead);
query.forEachComponents(
    // @ts-expect-error The callback cannot require a third component.
    (position: { x: number }, velocity: { speed: number }, extra: { y: number }) => {
        void position;
        void velocity;
        void extra;
    },
);
// @ts-expect-error The first component has the wrong shape.
query.forEachComponents((position: { x: string }) => {
    void position;
});

ecs.query(all(dead, hits, P, owner), all(V))
    .forEachComponents((position, velocity) => {
        const x: number = position.x;
        const speed: number = velocity.speed;

        void x;
        void speed;
    });
ecs.query(none(dead))
    .forEachComponents(() => {
        // No additional action is required.
    });
ecs.query(none(dead))
    // @ts-expect-error A None-only query declares no data arguments.
    .forEachComponents((position: { x: number }) => {
        void position;
    });

const numericP = numericComponent({ x: F32, value: I32 });
const numericV = numericComponent({ speed: F32 });

ecs.types.component(numericP)
    .component(numericV);
ecs.query(all(numericP, numericV), none(dead))
    .forEachColumns((ids, position, velocity) => {
        const floats: Float32Array = position.x;
        const integers: Int32Array = position.value;
        const velocityFloats: Float32Array = velocity.speed;
        const noAnyColumns: IsAny<typeof position> = false;

        void floats;
        void integers;
        void velocityFloats;
        void noAnyColumns;

        for (const id of ids) {
            position.x[id] = position.x[id] + velocity.speed[id];
        }

        // @ts-expect-error Borrowed IDs have a readonly numeric index.
        ids[0] = 999;
        // @ts-expect-error Mutating TypedArray.set is not exposed on the IDs interface.
        ids.set(new Uint32Array([1]));
        // @ts-expect-error The schema preserves the exact column names.
        position.missing[0] = 1;
        // @ts-expect-error The schema preserves the specific TypedArray type.
        const wrong: Float64Array = position.value;

        void wrong;
    });
// @ts-expect-error Object components are not numeric columns.
ecs.query(all(P))
    .forEachColumns(() => {
        // No additional action is required.
    });
// @ts-expect-error Mixed object/numeric selection does not provide the column API.
ecs.query(all(numericP, P))
    .forEachColumns(() => {
        // No additional action is required.
    });
// @ts-expect-error A None-only query contains no numeric components.
ecs.query(none(dead))
    .forEachColumns(() => {
        // No additional action is required.
    });
