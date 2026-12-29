// Self-reference import checks package exports and dist/*.d.ts without importing source files.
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
} from '@forge-ecs/core';
import { createSystem, createCallOnceSystem, createEventSystem } from '@forge-ecs/core';
import type { World, Entity } from '@forge-ecs/core';

const Position = component(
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
        // @ts-expect-error Declarations infer a real number, not any.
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
        // @ts-expect-error Declarations preserve the payload.
        value.missing;
    },
});
createEventSystem(damage, (value, world) => {
    world.sendEvent(damage, { amount: value.amount });
});
createSystem({
    // @ts-expect-error Typos are checked through package exports as well.
    update() {
        // No additional action is required.
    },
    destory() {
        // No additional action is required.
    },
});
// @ts-expect-error The factory does not widen the descriptor type through the handler.
createEventSystem(damage, (value: { amount: string }) => {
    // No additional action is required.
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

const healthDef = state(
    () => {
        return new Health();
    },
    { stableId: 'consumer.health' },
);

class Game extends FeatureBase {
    override registerTypes(w: ReturnType<typeof createWorld>): void {
        w.types.component(Position)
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
    .set(Position, { x: 1, y: 2 });
const coordinate: number = entity.ref(Position).x;

void coordinate;
w.state.get(healthDef)
    .setHealth(5);
w.registerEventReceiver(damage)
    .forEach((event) => {
        const n: number = event.value.amount;

        void n;
    });
// @ts-expect-error The exported descriptor preserves strict field types.
entity.set(Position, { x: 'x', y: 0 });
entity
    .multi(hits)
    // @ts-expect-error Exported Multi does not accept an invalid value.
    .add({ radius: false });
// @ts-expect-error Exported Event preserves the payload type.
w.sendEvent(damage, { amount: '10' });
// @ts-expect-error A resource generic cannot be widened by a second argument.
w.setResource(clock, { dt: '1' });
w.state
    .get(healthDef)
    // @ts-expect-error A concrete state method preserves its argument type.
    .setHealth('10');

const NumericPosition = numericComponent({ x: F32, flags: I32 });

w.types.component(NumericPosition);
w.newEntity()
    .ensure(NumericPosition);
w.query(all(Position))
    .forEachComponents((p) => {
        p.x += 1;
    });
w.query(all(NumericPosition))
    .forEachColumns((ids, p) => {
        const x: Float32Array = p.x;
        const flags: Int32Array = p.flags;

        void x;
        void flags;

        for (const id of ids) {
            p.x[id] = p.x[id] + 1;
        }

        // @ts-expect-error The ID buffer cannot be changed through public declarations.
        ids[0] = 0;
        // @ts-expect-error schema fields inferred through package exports
        p.unknown[0] = 1;
    });
// @ts-expect-error Object components do not provide the numeric API.
w.query(all(Position))
    .forEachColumns(() => {
        // No additional action is required.
    });

const owner = relation({ many: true });

w.types.relation(owner);
entity.setMany([Position, { x: 1, y: 2 }]);

const copied = entity.clone(Position);

entity.copyTo(copied.gid, Position);
w.query(and(all(Position), or(any(NumericPosition), not(relatedTo(owner, entity)))))
    .forEachComponents((p) => {
        p.x++;
    });
w.query(all(Position), withTarget(owner, all(Position)))
    .where((e) => {
        return e.read(Position).x > 0;
    })
    .count();
w.query(reachableFrom(owner, entity))
    .contains(copied);
// @ts-expect-error tuple values remain typed through published declarations
entity.setMany([Position, { x: 'x', y: 0 }]);
w.query(or(all(Position), all(NumericPosition)))
    // @ts-expect-error optional Or branches cannot pretend to provide a required component
    .forEachComponents((p: { x: number }) => {
        void p;
    });

const ambiguous = Math.random() > 0.5 ? Position : NumericPosition;

// @ts-expect-error A union descriptor cannot lose its correlation with the tuple value through package declarations.
entity.setMany([ambiguous, { x: 1, y: 2 }]);
w.query(all(NumericPosition))
    .forEachColumns((ids, p) => {
        const x = p.x;

        for (const id of ids) {
            const value: number = x[id];

            x[id] += value;
            // @ts-expect-error An arbitrary index does not get a scoped guarantee through declarations.
            const unchecked: number = x[id + 1];

            void unchecked;
        }
    });

const consumerWorld = createWorld();
const consumerQuery = consumerWorld.query(all(Position));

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
    // Checks that the old method is absent.
});
