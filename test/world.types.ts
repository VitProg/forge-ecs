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
// @ts-expect-error тип нельзя расширить неверным value
e.set(position, { x: 'x', y: 2 });
// @ts-expect-error отсутствует обязательное поле
e.set(position, { x: 1 });
// @ts-expect-error readonly view
e.read(position).x = 2;
// @ts-expect-error произвольного поля нет
e.ref(position).health = 100;
// @ts-expect-error descriptor не строка
e.ref('Position');
// @ts-expect-error отсутствующий компонент выражен undefined
const required: { x: number; y: number } = e.tryGet(position);

void required;

const hit = multiComponent(() => {
    return { radius: 0 };
});

e.multi(hit)
    // @ts-expect-error нельзя передать неправильный тип в Multi.Add
    .add({ radius: 'large' });

const clock = resource<{ dt: number }>();

ecs.setResource(clock, { dt: 1 });
// @ts-expect-error wrong resource type
ecs.setResource(clock, { dt: '1' });
// @ts-expect-error tag не хранит данные компонента
e.set(tag(), {});
// @ts-expect-error event не допускается как query component
all(event<number>());
// @ts-expect-error ссылка принимает только Entity/GID
e.link(relation(), { id: 1 });
