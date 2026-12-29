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
        // @ts-expect-error A number produced by arithmetic is not a validated index.
        const neighbor: number = x[id + 1];
        // @ts-expect-error The guarantee is lost when widened to a raw TypedArray.
        const erased: number = concrete[id];
        // @ts-expect-error An ordinary number cannot be passed off as a scoped index.
        const forged: typeof id = 100;

        // @ts-expect-error Numeric write does not accept a string.
        x[id] = '1';
        void neighbor;
        void erased;
        void forged;
    }

    // @ts-expect-error An arbitrary index may still be outside the array.
    const unchecked: number = x[100];
    // @ts-expect-error An ID at an arbitrary list index may also be absent.
    const uncheckedId: number = ids[100];
    const first = ids[0];

    if (first !== undefined) {
        const checked: number = x[first];

        void checked;
    }

    const sliced = x.subarray(1);

    for (const id of ids) {
        // @ts-expect-error subarray uses a different index space.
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
                    // @ts-expect-error A scoped ID cannot be explicitly reassigned to an index from another callback.
                    const foreign: typeof outerId = id;

                    void foreign;
                }
            }
        });
});

/** An explicit reusable generic handler preserves the association between IDs and columns. */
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
/** Previous explicit raw annotations remain valid but require ordinary checks. */
function legacy(ids: EntityIds, p: NumericColumns<typeof schema>): void {
    for (const id of ids) {
        // @ts-expect-error A raw annotation intentionally has no scoped proof.
        const unchecked: number = p.x[id];

        void unchecked;
    }
}

world.query(all(position))
    .forEachColumns(legacy);

const slots = new NumericSlots(schema);
// @ts-expect-error Low-level storage does not prove that an arbitrary id exists.
const lowLevel: number = slots.columns.x[0];

void lowLevel;
