import {
    all,
    component,
    createWorld,
    event,
    multiComponent,
    relation,
    resource,
    tag,
} from '../src/index.js';

const position = component(() => {
    return { x: 0, y: 0 };
});
const ecs = createWorld();

ecs.types.component(position);
ecs.initialize();

const e = ecs.newEntity();

e.set(position, { x: 1, y: 2 });

const x: number = e.ref(position).x;

void x;
// @ts-expect-error The type cannot be widened with an invalid value.
e.set(position, { x: 'x', y: 2 });
// @ts-expect-error A required field is missing.
e.set(position, { x: 1 });
// @ts-expect-error readonly view
e.read(position).x = 2;
// @ts-expect-error There is no arbitrary field.
e.ref(position).health = 100;
// @ts-expect-error Descriptor is not a string.
e.ref('Position');
// @ts-expect-error Missing component is represented as undefined.
const required: { x: number; y: number } = e.tryGet(position);

void required;

const hit = multiComponent(() => {
    return { radius: 0 };
});

e.multi(hit)
    // @ts-expect-error An incorrect type cannot be passed to Multi.Add.
    .add({ radius: 'large' });

const clock = resource<{ dt: number }>();

ecs.setResource(clock, { dt: 1 });
// @ts-expect-error wrong resource type
ecs.setResource(clock, { dt: '1' });
// @ts-expect-error A tag does not store component data.
e.set(tag(), {});
// @ts-expect-error An event is not allowed as a query component.
all(event<number>());
// @ts-expect-error A reference accepts only Entity/GID.
e.link(relation(), { id: 1 });
