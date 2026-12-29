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

        // @ts-expect-error There is no unknown numeric field.
        position.velocity;
        // @ts-expect-error The borrowed ID list is readonly.
        ids[0] = 3;
    });
// @ts-expect-error There is no unknown field.
slots.columns.velocity;
// @ts-expect-error A numeric record does not accept a string.
slots.set(0, { x: '1', mass: 2, health: 3, mask: 4 });
// @ts-expect-error A field is missing.
slots.set(0, { x: 1, mass: 2, health: 3 });
// @ts-expect-error columns does not allow replacing the array.
slots.columns.x = new Float32Array(4);
// @ts-expect-error Uint32Array is not Float32Array.
const wrong: Float32Array = columns.mask;

void wrong;
// @ts-expect-error schema requires a runtime numeric descriptor.
numericComponent({ x: 'f32' });
numericComponent(
    { x: F32 },
    {
        // @ts-expect-error Options must not widen the numeric record.
        clone: (_value: { x: string }) => {
            return { x: '1' };
        },
    },
);
w.newEntity()
    // @ts-expect-error The descriptor does not let Set widen the type through a second argument.
    .set(position, { x: '1', mass: 2, health: 3, mask: 4 });
