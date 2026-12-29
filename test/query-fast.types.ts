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
    // @ts-expect-error известные fields не расширяются до произвольных ключей
    position.missing = 1;
    // @ts-expect-error числовое поле остаётся числовым
    position.x = '1';
    // @ts-expect-error компоненты не смешиваются по форме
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
// @ts-expect-error Ensure принимает descriptor компонента, а не строку
ensuredEntity.ensure('P');
// @ts-expect-error Ensure не принимает tag вместо компонента
ensuredEntity.ensure(dead);
query.forEachComponents(
    // @ts-expect-error callback не может требовать третий компонент
    (position: { x: number }, velocity: { speed: number }, extra: { y: number }) => {
        void position;
        void velocity;
        void extra;
    },
);
// @ts-expect-error неверная форма первого компонента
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
        // Дополнительных действий не требуется.
    });
ecs.query(none(dead))
    // @ts-expect-error None-only query не объявляет data-аргументов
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

        // @ts-expect-error borrowed IDs имеют readonly numeric index
        ids[0] = 999;
        // @ts-expect-error mutating TypedArray.set не раскрывается в IDs interface
        ids.set(new Uint32Array([1]));
        // @ts-expect-error схема сохраняет точные имена колонок
        position.missing[0] = 1;
        // @ts-expect-error схема сохраняет конкретный TypedArray type
        const wrong: Float64Array = position.value;

        void wrong;
    });
// @ts-expect-error объектные компоненты не являются numeric columns
ecs.query(all(P))
    .forEachColumns(() => {
        // Дополнительных действий не требуется.
    });
// @ts-expect-error смешанная object/numeric selection не даёт column API
ecs.query(all(numericP, P))
    .forEachColumns(() => {
        // Дополнительных действий не требуется.
    });
// @ts-expect-error None-only query не содержит numeric компонентов
ecs.query(none(dead))
    .forEachColumns(() => {
        // Дополнительных действий не требуется.
    });
