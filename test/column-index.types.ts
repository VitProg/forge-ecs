import {
    all,
    createWorld,
    F32,
    F64,
    I32,
    U32,
    numericComponent,
    NumericSlots,
} from '../src/index.js';
import type { QueryEntityIds, QueryNumericColumns } from '../src/index.js';
import type { EntityIds, NumericColumns } from '../src/index.js';

const schema = { x: F32, precise: F64, health: I32, flags: U32 };
const position = numericComponent(schema);
const velocity = numericComponent({ x: F32 });
const world = createWorld();

world.types.component(position)
    .component(velocity);
world.initialize();

const query = world.query(all(position, velocity));

query.forEachColumns((ids, p, v) => {
    const x = p.x;
    const concrete: Float32Array = x;
    const double: Float64Array = p.precise;
    const integer: Int32Array = p.health;
    const unsigned: Uint32Array = p.flags;

    void concrete;
    void double;
    void integer;
    void unsigned;

    for (const id of ids) {
        const valid: number = x[id];

        p.x[id] += v.x[id] * 0.5;
        p.precise[id] = p.precise[id] + valid;
        p.health[id] -= 1;
        p.flags[id] = p.flags[id] | 1;

        const numericId: number = id;

        void numericId;
        // @ts-expect-error число, полученное арифметикой, не является проверенным индексом
        const neighbor: number = x[id + 1];
        // @ts-expect-error после расширения до raw TypedArray гарантия теряется
        const erased: number = concrete[id];
        // @ts-expect-error обычный number нельзя выдать за scoped индекс
        const forged: typeof id = 100;

        // @ts-expect-error числовая запись не принимает строку
        x[id] = '1';
        void neighbor;
        void erased;
        void forged;
    }

    // @ts-expect-error произвольный индекс по-прежнему может быть вне массива
    const unchecked: number = x[100];
    // @ts-expect-error ID по произвольному индексу списка также может отсутствовать
    const uncheckedId: number = ids[100];
    const first = ids[0];

    if (first !== undefined) {
        const checked: number = x[first];

        void checked;
    }

    const sliced = x.subarray(1);

    for (const id of ids) {
        // @ts-expect-error subarray имеет другую систему индексов
        const moved: number = sliced[id];

        void moved;
    }

    void unchecked;
    void uncheckedId;
    world.query(all(velocity))
        .forEachColumns((otherIds, other) => {
            for (const id of otherIds) {
                other.x[id] += 1;

                for (const outerId of ids) {
                    // @ts-expect-error scoped ID нельзя явно переназначить индексу другого callback
                    const foreign: typeof outerId = id;

                    void foreign;
                }
            }
        });
});

/** Явный reusable generic handler сохраняет связь ID с колонками. */
function update<Scope>(
    ids: QueryEntityIds<Scope>,
    p: QueryNumericColumns<typeof schema, Scope>,
): void {
    for (const id of ids) {
        p.x[id] += p.precise[id];
    }
}

world.query(all(position))
    .forEachColumns(update);
/** Прежние явные raw annotations остаются допустимыми, но требуют обычных проверок. */
function legacy(ids: EntityIds, p: NumericColumns<typeof schema>): void {
    for (const id of ids) {
        // @ts-expect-error raw annotation сознательно не содержит scoped доказательства
        const unchecked: number = p.x[id];

        void unchecked;
    }
}

world.query(all(position))
    .forEachColumns(legacy);

const slots = new NumericSlots(schema);
// @ts-expect-error low-level storage не доказывает существование произвольного id
const lowLevel: number = slots.columns.x[0];

void lowLevel;
