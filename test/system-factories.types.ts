import {
    createSystem,
    createCallOnceSystem,
    createEventSystem,
    createWorld,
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
        // @ts-expect-error параметры выведены, а не any
        const bad: string = dt;

        void bad;
        // @ts-expect-error мир сохраняет проверку payload
        world.sendEvent(damage, { amount: '1' });
    },
    destroy(world) {
        const typed: World = world;

        void typed;
    },
});
const w = createWorld();

// Фабрика сохраняет заданные lifecycle-методы обязательными: optional chaining не требуется.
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

// @ts-expect-error отсутствующий lifecycle-метод не появляется в результате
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
        // @ts-expect-error payload выведен из descriptor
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
    // @ts-expect-error payload не any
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
    // @ts-expect-error Update обязателен
    init(world: World) {
        // Дополнительных действий не требуется.
    },
});
// @ts-expect-error неверная сигнатура dt
createSystem((dt: string) => {
    // Дополнительных действий не требуется.
});
createSystem({
    // @ts-expect-error опечатка lifecycle-имени
    update() {
        // Дополнительных действий не требуется.
    },
    destory() {
        // Дополнительных действий не требуется.
    },
});
createCallOnceSystem({
    // @ts-expect-error Init обязателен для once
    destroy(world: World) {
        // Дополнительных действий не требуется.
    },
});
createCallOnceSystem({
    // @ts-expect-error неизвестный метод
    init() {
        // Дополнительных действий не требуется.
    },
    update() {
        // Дополнительных действий не требуется.
    },
});
// @ts-expect-error обработчик не может переопределить payload descriptor
createEventSystem(damage, (value: { amount: string }) => {
    // Дополнительных действий не требуется.
});
createEventSystem(damage, {
    // @ts-expect-error обработчик не может сузить payload descriptor
    handle: (value: { amount: 1 }) => {
        // Дополнительных действий не требуется.
    },
});
createEventSystem(damage, {
    // @ts-expect-error Handle обязателен
    init(world: World) {
        // Дополнительных действий не требуется.
    },
});
createEventSystem(damage, {
    // @ts-expect-error опечатка lifecycle-имени
    handle() {
        // Дополнительных действий не требуется.
    },
    destory() {
        // Дополнительных действий не требуется.
    },
});
