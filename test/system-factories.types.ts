import {
    createSystem,
    createCallOnceSystem,
    createEventSystem,
    createWorld,
    component,
    all,
    event,
} from '../src/index.js';
import type { World } from '../src/index.js';

const damage = event<{ amount: number }>();
const movement = createSystem({
    init(world) {
        const typed: World = world;

        void typed;
    },
    update(dt, world) {
        const elapsed: number = dt;

        world.sendEvent(damage, { amount: elapsed });
        // @ts-expect-error Parameters are inferred, not any.
        const bad: string = dt;

        void bad;
        // @ts-expect-error The world preserves payload checking.
        world.sendEvent(damage, { amount: '1' });
    },
    destroy(world) {
        const typed: World = world;

        void typed;
    },
});
const w = createWorld();

// The factory preserves the specified lifecycle methods as required; optional chaining is unnecessary.
movement.init(w);
movement.update(1, w);
movement.destroy(w);

const short = createSystem((dt, world) => {
    const elapsed: number = dt;

    world.sendEvent(damage, { amount: elapsed });
});

short(1, w);

const updateOnly = createSystem({
    update(dt, world) {
        world.sendEvent(damage, { amount: dt });
    },
});

// @ts-expect-error A missing lifecycle method does not appear in the result.
updateOnly.init(w);

const once = createCallOnceSystem({
    init(world) {
        const typed: World = world;

        void typed;
    },
    destroy(world) {
        const typed: World = world;

        void typed;
    },
});

once.init(w);
once.destroy(w);

const onceFunction = createCallOnceSystem((world) => {
    const typed: World = world;

    void typed;
});

onceFunction(w);

const receiver = createEventSystem(damage, {
    init(world) {
        const typed: World = world;

        void typed;
    },
    handle(value, world) {
        const amount: number = value.amount;

        world.sendEvent(damage, { amount });
        // @ts-expect-error Payload is inferred from the descriptor.
        value.missing;
    },
    destroy(world) {
        const typed: World = world;

        void typed;
    },
});

receiver.init(w);
receiver.handle({ amount: 1 }, w);
receiver.destroy(w);

const receiverFunction = createEventSystem(damage, (value, world) => {
    const amount: number = value.amount;

    world.sendEvent(damage, { amount });
    // @ts-expect-error Payload is not any.
    const bad: string = value.amount;

    void bad;
});

w.systems.addUpdate(movement)
    .addFixed(short)
    .addLate(updateOnly)
    .addRender(movement)
    .addRateLimitedUpdate(10, short)
    .addCallOnce(once)
    .addCallOnce(onceFunction)
    .addEventReceiver(damage, receiver)
    .addEventReceiver(damage, receiverFunction);
createSystem({
    // @ts-expect-error Update is required.
    init(world: World) {
        // No additional action is required.
    },
});
// @ts-expect-error Incorrect dt signature.
createSystem((dt: string) => {
    // No additional action is required.
});
createSystem({
    // @ts-expect-error Misspelled lifecycle name.
    update() {
        // No additional action is required.
    },
    destory() {
        // No additional action is required.
    },
});
createCallOnceSystem({
    // @ts-expect-error Init is required for once.
    destroy(world: World) {
        // No additional action is required.
    },
});
createCallOnceSystem({
    // @ts-expect-error Unknown method.
    init() {
        // No additional action is required.
    },
    update() {
        // No additional action is required.
    },
});
// @ts-expect-error The handler cannot override the descriptor payload.
createEventSystem(damage, (value: { amount: string }) => {
    // No additional action is required.
});
createEventSystem(damage, {
    // @ts-expect-error The handler cannot narrow the descriptor payload.
    handle: (value: { amount: 1 }) => {
        // No additional action is required.
    },
});
createEventSystem(damage, {
    // @ts-expect-error Handle is required.
    init(world: World) {
        // No additional action is required.
    },
});
createEventSystem(damage, {
    // @ts-expect-error Misspelled lifecycle name.
    handle() {
        // No additional action is required.
    },
    destory() {
        // No additional action is required.
    },
});

const Position = component(() => {
    return { x: 0 };
});
const contextual = createSystem({
    createContext(ecs) {
        return {
            query: ecs.query(all(Position)),
            elapsed: 0,
        };
    },
    init(context, ecs) {
        const elapsed: number = context.elapsed;
        const world: World = ecs;

        void elapsed;
        void world;
        // @ts-expect-error Context fields are inferred from createContext.
        context.missing;
    },
    update(context, dt, ecs) {
        context.elapsed += dt;
        const queryCount: number = context.query.count();
        const world: World = ecs;

        void queryCount;
        void world;
    },
    destroy(context, ecs) {
        const elapsed: number = context.elapsed;
        const world: World = ecs;

        void elapsed;
        void world;
    },
});

w.systems.addUpdate(contextual)
    .addFixed(contextual)
    .addLate(contextual)
    .addRender(contextual)
    .addRateLimitedUpdate(2, contextual);
createSystem({
    // @ts-expect-error Context system definitions require createContext.
    update(context: { value: number }, dt: number, ecs: World) {
        context.value += dt;
        void ecs;
    },
});
