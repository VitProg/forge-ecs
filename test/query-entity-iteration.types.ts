import {
    all,
    any,
    component,
    createWorld,
    numericComponent,
    or,
    tag,
    F32,
    I32,
} from '../src/index.js';

const position = component(() => {
    return { x: 0, y: 0 };
});
const velocity = component(() => {
    return { speed: 0 };
});
const extra = component(() => {
    return { value: 0 };
});
const marker = tag();
const ecs = createWorld();

ecs.types.component(position)
    .component(velocity)
    .component(extra)
    .tag(marker);
ecs.initialize();

const query = ecs.query(all(position, velocity), any(marker));

query.forEachEntityComponents((entity, p, v) => {
    const typedEntity: typeof entity = entity;
    const x: number = p.x;
    const speed: number = v.speed;

    void typedEntity;
    void x;
    void speed;
    p.x += v.speed;
});
query.forEachStableEntityComponents((entity, p, v) => {
    const alive: boolean = entity.isAlive;
    const y: number = p.y;

    void alive;
    void y;
    v.speed += p.x;
});
query.forEachStableEntityComponents((entity) => {
    const id: number = entity.id;

    void id;
});

// @ts-expect-error callback cannot request a component outside mandatory all()
query.forEachEntityComponents((entity, p, v, e: { value: number }) => {
    void entity;
    void p;
    void v;
    void e;
});
// @ts-expect-error callback component schema is exact
query.forEachEntityComponents((entity, p: { x: string; y: number }) => {
    void entity;
    void p;
});

const tagOnly = ecs.query(all(marker));

tagOnly.forEachEntityComponents((entity) => {
    const id: number = entity.id;

    void id;
});
// @ts-expect-error tag-only callback has no component data arguments
tagOnly.forEachEntityComponents((entity, data: { x: number }) => {
    void entity;
    void data;
});

const many = ecs.query(all(position, velocity, extra));

many.forEachEntityComponents((entity, p, v, e) => {
    const first: typeof entity = entity;
    const x: number = p.x;
    const speed: number = v.speed;
    const value: number = e.value;

    void first;
    void x;
    void speed;
    void value;
});
many.forEachStableEntityComponents((entity, p, v, e) => {
    const id: number = entity.id;
    const total: number = p.x + v.speed + e.value;

    void id;
    void total;
});

const iterated = query.iterate();

for (const entity of iterated) {
    const id: number = entity.id;

    void id;
}

for (const [entity, p, v] of query.iterateComponents()) {
    const id: number = entity.id;
    const x: number = p.x;
    const speed: number = v.speed;

    void id;
    void x;
    void speed;
}

const tuple = query.iterateComponents()
    .next().value;

if (tuple !== undefined) {
    const entityId: number = tuple[0].id;
    const componentX: number = tuple[1].x;

    void entityId;
    void componentX;
    // @ts-expect-error tuple structure is readonly, component values remain mutable
    tuple[0] = ecs.newEntity();
    // @ts-expect-error next().value is strongly typed, not any
    const invalid: string = tuple[1].x;

    void invalid;
}

const numericPosition = numericComponent({ x: F32, count: I32 });
const numericVelocity = numericComponent({ speed: F32 });

ecs.types.component(numericPosition)
    .component(numericVelocity);
const numericQuery = ecs.query(all(numericPosition, numericVelocity));

numericQuery.forEachEntityComponents((entity, p, v) => {
    const x: number = p.x;
    const count: number = p.count;
    const speed: number = v.speed;

    void x;
    void count;
    void speed;
    p.x += v.speed;
});

const logical = ecs.query(all(position), or(all(velocity), all(extra)));

logical.forEachEntityComponents((entity, p) => {
    const id: number = entity.id;
    const x: number = p.x;

    void id;
    void x;
});
// @ts-expect-error or() components are not guaranteed and do not become callback arguments
logical.forEachEntityComponents((entity, p, v: { speed: number }) => {
    void entity;
    void p;
    void v;
});
