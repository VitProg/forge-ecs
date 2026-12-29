import { numericComponent, NumericSlots, F32, F64, I32, U32 } from '../src/numeric.js';
import type { NumericRecord, NumericColumns } from '../src/numeric.js';
import { all, createWorld } from '../src/world.js';

const schema = { x: F32, mass: F64, health: I32, mask: U32 };
const position = numericComponent(schema);
const data: NumericRecord<typeof schema> = { x: 1, mass: 2, health: 3, mask: 4 };

data.x = 5;

const slots = new NumericSlots(schema);

slots.set(0, data);

const columns: NumericColumns<typeof schema> = slots.columns;
const x: Float32Array = columns.x;
const mass: Float64Array = columns.mass;
const health: Int32Array = columns.health;
const mask: Uint32Array = columns.mask;

void x;
void mass;
void health;
void mask;

const w = createWorld();

w.types.component(position);
w.initialize();
w
    .newEntity()
    .set(position, data)
    .ref(position).x = 5;

const entity = w.newEntity()
    .ensure(position);

entity.ref(position).health = 5;
w.query(all(position))
    .forEachComponents((position) => {
        const x: number = position.x;

        position.mass += x;
    });
w.query(all(position))
    .forEachColumns((ids, position) => {
        const x = position.x;
        const health = position.health;
        const floatType: Float32Array = x;
        const integerType: Int32Array = health;

        void floatType;
        void integerType;

        for (const id of ids) {
            health[id] = Math.trunc(x[id]);
        }

        // @ts-expect-error неизвестного numeric поля нет
        position.velocity;
        // @ts-expect-error borrowed ID список readonly
        ids[0] = 3;
    });
// @ts-expect-error неизвестного поля нет
slots.columns.velocity;
// @ts-expect-error числовой record не принимает строку
slots.set(0, { x: '1', mass: 2, health: 3, mask: 4 });
// @ts-expect-error отсутствует поле
slots.set(0, { x: 1, mass: 2, health: 3 });
// @ts-expect-error columns не позволяет заменить массив
slots.columns.x = new Float32Array(4);
// @ts-expect-error Uint32Array не является Float32Array
const wrong: Float32Array = columns.mask;

void wrong;
// @ts-expect-error schema требует runtime numeric descriptor
numericComponent({ x: 'f32' });
numericComponent(
    { x: F32 },
    {
        // @ts-expect-error options не должны расширять numeric record
        clone: (_value: { x: string }) => {
            return { x: '1' };
        },
    },
);
w.newEntity()
    // @ts-expect-error descriptor не даёт Set расширить тип вторым аргументом
    .set(position, { x: '1', mass: 2, health: 3, mask: 4 });
