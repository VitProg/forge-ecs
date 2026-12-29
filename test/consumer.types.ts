// Self-reference импорт проверяет package exports и dist/*.d.ts без импорта исходников.
import {
    all,
    any,
    and,
    or,
    not,
    relatedTo,
    reachableFrom,
    withTarget,
    relation,
    component,
    createWorld,
    event,
    FeatureBase,
    flatCodec,
    multiComponent,
    resource,
    state,
    StateBase,
    numericComponent,
    F32,
    I32,
} from 'forge-ecs';
import { createSystem, createCallOnceSystem, createEventSystem } from 'forge-ecs';
import type { World, Entity } from 'forge-ecs';

const position = component(
    () => {
        return { x: 0, y: 0 };
    },
    { codec: flatCodec({ x: 0, y: 0 }) },
);
const damage = event<{ amount: number }>();
const movement = createSystem({
    init(world) {
        const typed: World = world;

        void typed;
    },
    update(dt, world) {
        const numeric: number = dt;

        world.sendEvent(damage, { amount: numeric });
        // @ts-expect-error declarations выводят настоящий number, не any
        const bad: string = dt;

        void bad;
    },
    destroy(world) {
        const typed: World = world;

        void typed;
    },
});

movement.init(createWorld());
movement.destroy(createWorld());
createSystem((dt, world) => {
    const numeric: number = dt;
    const typed: World = world;

    void numeric;
    void typed;
});
createCallOnceSystem({
    init(world) {
        const typed: World = world;

        void typed;
    },
});
createEventSystem(damage, {
    handle(value, world) {
        world.sendEvent(damage, { amount: value.amount });
        // @ts-expect-error declarations сохраняют payload
        value.missing;
    },
});
createEventSystem(damage, (value, world) => {
    world.sendEvent(damage, { amount: value.amount });
});
createSystem({
    // @ts-expect-error опечатки проверяются и через package exports
    update() {
        // Дополнительных действий не требуется.
    },
    destory() {
        // Дополнительных действий не требуется.
    },
});
// @ts-expect-error фабрика не расширяет тип descriptor обработчиком
createEventSystem(damage, (value: { amount: string }) => {
    // Дополнительных действий не требуется.
});

const hits = multiComponent(() => {
    return { radius: 0 };
});
const clock = resource<{ dt: number }>();

enum Dirty {
    Health = 1,
}

class Health extends StateBase<Dirty, { health: number }> {
    constructor() {
        super({ health: 100 }, Dirty.Health);
    }

    setHealth(value: number): void {
        this.setField('health', value, Dirty.Health);
    }
}

const healthDef = state(() => {
    return new Health();
});

class Game extends FeatureBase {
    override registerTypes(w: ReturnType<typeof createWorld>): void {
        w.types.component(position)
            .multi(hits);
    }

    override registerState(w: ReturnType<typeof createWorld>): void {
        w.state.register(healthDef);
    }
}

const w = createWorld();

w.addFeature(new Game());
w.initialize();

const entity = w.newEntity()
    .set(position, { x: 1, y: 2 });
const coordinate: number = entity.ref(position).x;

void coordinate;
w.state.get(healthDef)
    .setHealth(5);
w.registerEventReceiver(damage)
    .forEach((event) => {
        const n: number = event.value.amount;

        void n;
    });
// @ts-expect-error exported descriptor сохраняет строгий тип полей
entity.set(position, { x: 'x', y: 0 });
entity
    .multi(hits)
    // @ts-expect-error exported Multi не принимает неверное значение
    .add({ radius: false });
// @ts-expect-error exported Event сохраняет payload type
w.sendEvent(damage, { amount: '10' });
// @ts-expect-error resource generic нельзя расширить вторым аргументом
w.setResource(clock, { dt: '1' });
w.state
    .get(healthDef)
    // @ts-expect-error конкретный state method сохраняет тип аргумента
    .setHealth('10');

const numericPosition = numericComponent({ x: F32, flags: I32 });

w.types.component(numericPosition);
w.newEntity()
    .ensure(numericPosition);
w.query(all(position))
    .forEachComponents((p) => {
        p.x += 1;
    });
w.query(all(numericPosition))
    .forEachColumns((ids, p) => {
        const x: Float32Array = p.x;
        const flags: Int32Array = p.flags;

        void x;
        void flags;

        for (const id of ids) {
            p.x[id] = p.x[id] + 1;
        }

        // @ts-expect-error ID buffer нельзя менять через public declarations
        ids[0] = 0;
        // @ts-expect-error schema fields inferred through package exports
        p.unknown[0] = 1;
    });
// @ts-expect-error object components не дают numeric API
w.query(all(position))
    .forEachColumns(() => {
        // Дополнительных действий не требуется.
    });

const owner = relation({ many: true });

w.types.relation(owner);
entity.setMany([position, { x: 1, y: 2 }]);

const copied = entity.clone(position);

entity.copyTo(copied.gid, position);
w.query(and(all(position), or(any(numericPosition), not(relatedTo(owner, entity)))))
    .forEachComponents((p) => {
        p.x++;
    });
w.query(all(position), withTarget(owner, all(position)))
    .where((e) => {
        return e.read(position).x > 0;
    })
    .count();
w.query(reachableFrom(owner, entity))
    .contains(copied);
// @ts-expect-error tuple values remain typed through published declarations
entity.setMany([position, { x: 'x', y: 0 }]);
w.query(or(all(position), all(numericPosition)))
    // @ts-expect-error optional Or branches cannot pretend to provide a required component
    .forEachComponents((p: { x: number }) => {
        void p;
    });

const ambiguous = Math.random() > 0.5 ? position : numericPosition;

// @ts-expect-error union descriptor не может потерять корреляцию с tuple value через package declarations
entity.setMany([ambiguous, { x: 1, y: 2 }]);
w.query(all(numericPosition))
    .forEachColumns((ids, p) => {
        const x = p.x;

        for (const id of ids) {
            const value: number = x[id];

            x[id] += value;
            // @ts-expect-error произвольный индекс не получает scoped гарантию через declarations
            const unchecked: number = x[id + 1];

            void unchecked;
        }
    });

const consumerWorld = createWorld();
const consumerQuery = consumerWorld.query(all(position));

consumerQuery.forEachEntityComponents((entity, p) => {
    const typed: Entity = entity;
    const numeric: number = p.x;

    void typed;
    void numeric;
});
consumerQuery.forEachStableEntityComponents((entity, p) => {
    const numeric: number = p.y;

    void entity;
    void numeric;
});

for (const [entity, p] of consumerQuery.iterateComponents()) {
    const typed: Entity = entity;
    const numeric: number = p.x;

    void typed;
    void numeric;
}

const consumerNext = consumerQuery.iterateComponents()
    .next();

if (!consumerNext.done) {
    const numeric: number = consumerNext.value[1].x;

    void numeric;
    // @ts-expect-error declarations do not leak any through IteratorResult
    const wrong: string = consumerNext.value[1].x;

    void wrong;
}

// @ts-expect-error no PascalCase compatibility alias
consumerWorld.NewEntity();
// @ts-expect-error no old callback alias
consumerQuery.For(() => {
    // Проверка отсутствия старого метода.
});
