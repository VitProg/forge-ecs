import { component, createWorld, F64, numericComponent, tag } from '@forge-ecs/core';
import { createSpatialIndex, type Point2D, type SpatialIndex } from '@forge-ecs/spatial';

const Position = component(() => {
    return {
        x: 0,
        y: 0,
    };
});
const NumericPosition = numericComponent({ x: F64, y: F64 });
const Hostile = tag({ name: 'Hostile' });

const ecs = createWorld();

ecs.types
    .component(Position)
    .component(NumericPosition)
    .tag(Hostile);

const spatial: SpatialIndex = createSpatialIndex(ecs, {
    position: Position,
    readPosition(position) {
        // @ts-expect-error The inferred component view is read-only.
        position.x = 2;

        // @ts-expect-error The inferred component has no z field.
        const unknownField = position.z;

        void unknownField;

        return {
            x: position.x,
            y: position.y,
        };
    },
    cellSize: 8,
});
const numericSpatial = createSpatialIndex(ecs, {
    position: NumericPosition,
    readPosition(position) {
        return {
            x: position.x,
            y: position.y,
        };
    },
    cellSize: 4,
});

numericSpatial.updateNumericColumns();

// @ts-expect-error Ordinary component indexes do not expose the numeric columns update path.
spatial.updateNumericColumns();

// @ts-expect-error A component descriptor is not a TagDef.
spatial.queryRadius({ x: 0, y: 0 }, 4, { allTags: [Position] });

const invalidSpatial = createSpatialIndex(ecs, {
    position: Position,
    // @ts-expect-error A position reader must return both Point2D coordinates.
    readPosition() {
        return {
            x: 0,
        };
    },
    cellSize: 1,
});

void spatial;
void numericSpatial;
void Hostile;
void invalidSpatial;
