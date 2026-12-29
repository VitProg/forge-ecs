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
// @ts-expect-error тип второй пары связан с её descriptor
e.setMany([P, { x: 3 }], [V, { speed: '4' }]);
// @ts-expect-error NewEntity не расширяет тип поля из неверного value
ecs.newEntity([P, { x: '1' }]);
// @ts-expect-error отсутствует обязательное поле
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
    // @ts-expect-error Or не гарантирует присутствие обоих компонентов
    .forEachComponents((p: { x: number }) => {
        void p;
    });
ecs.query(any(P, V))
    // @ts-expect-error Any не передаёт необязательный компонент как обязательный callback argument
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
// @ts-expect-error columns не выводятся из необязательной Or-ветки
ecs.query(or(all(N), all(P)))
    .forEachColumns(() => {
        // Дополнительных действий не требуется.
    });
ecs.query(all(P))
    // @ts-expect-error Where синхронный и boolean
    .where(async () => {
        return true;
    });
// @ts-expect-error graph оператор требует RelationDef
ecs.query(relatedTo(P, e));
ecs.query(all(P), withTarget(R, any(V, N)))
    .forEachComponents((p) => {
        p.x++;
    });
ecs.query(all(P))
    .set(P, { x: 2 });
ecs.query(all(P))
    // @ts-expect-error batch Set сохраняет конкретный component data type
    .set(P, { x: '2' });
// @ts-expect-error AddMany не принимает relation
e.addMany(R);
// @ts-expect-error SetMany не принимает relation/value
e.setMany([R, {}]);

const uncertain = Math.random() > 0.5 ? P : V;

// @ts-expect-error union descriptor необходимо сузить до установки конкретного value
e.setMany([uncertain, { x: 1 }]);
ecs.query()
    // @ts-expect-error Query.Set также не принимает несогласованную union пару
    .set(uncertain, { x: 1 });
