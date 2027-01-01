import { all, createFeature, F32, numericComponent, tag } from '@forge-ecs/core';
import type { FeatureDef, SystemFunction, World } from '@forge-ecs/core';

/** Object position in the XY plane. */
export const Position = numericComponent(
    { x: F32, y: F32 },
    { name: 'movement.position', stableId: '@forge-ecs/movement/position@1' },
);
/** Position captured before the current movement update. */
export const PreviousPosition = numericComponent(
    { x: F32, y: F32 },
    {
        name: 'movement.previous-position',
        stableId: '@forge-ecs/movement/previous-position@1',
    },
);
/** Orientation in radians around the Z axis. */
export const Rotation = numericComponent(
    { angle: F32 },
    { name: 'movement.rotation', stableId: '@forge-ecs/movement/rotation@1' },
);
/** Orientation captured before the current movement update. */
export const PreviousRotation = numericComponent(
    { angle: F32 },
    {
        name: 'movement.previous-rotation',
        stableId: '@forge-ecs/movement/previous-rotation@1',
    },
);
/** Velocity in coordinate units per second. */
export const Velocity = numericComponent(
    { x: F32, y: F32 },
    { name: 'movement.velocity', stableId: '@forge-ecs/movement/velocity@1' },
);
/** Explicit opt-in for free movement. */
export const FreeMovementTag = tag({
    name: 'movement.free',
    stableId: '@forge-ecs/movement/free@1',
});

/** Copies current pose into previous-pose columns before movement. */
export function createPoseHistorySystem(): SystemFunction {
    return (_dt, world) => {
        world.query(all(Position, PreviousPosition))
            .forEachColumns((ids, current, previous) => {
                for (const id of ids) {
                    previous.x[id] = current.x[id];
                    previous.y[id] = current.y[id];
                }
            });
        world.query(all(Rotation, PreviousRotation))
            .forEachColumns((ids, current, previous) => {
                for (const id of ids) {
                    previous.angle[id] = current.angle[id];
                }
            });
    };
}

/** Moves only entities explicitly marked with FreeMovementTag. */
export function createFreeMovementSystem(): SystemFunction {
    return (dtSeconds, world) => {
        if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) {
            return;
        }

        world.query(all(Position, Velocity, FreeMovementTag))
            .forEachColumns((ids, position, velocity) => {
                for (const id of ids) {
                    position.x[id] += velocity.x[id] * dtSeconds;
                    position.y[id] += velocity.y[id] * dtSeconds;
                }
            });
    };
}

/** Orients free-moving entities along nonzero velocity. */
export function createVelocityOrientationSystem(): SystemFunction {
    return (dtSeconds, world) => {
        if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) {
            return;
        }

        world.query(all(Rotation, Velocity, FreeMovementTag))
            .forEachColumns((ids, rotation, velocity) => {
                for (const id of ids) {
                    const x = velocity.x[id];
                    const y = velocity.y[id];

                    if (x !== 0 || y !== 0) {
                        rotation.angle[id] = Math.atan2(y, x);
                    }
                }
            });
    };
}

/** Position of the feature systems relative to other update systems. */
export interface MovementFeatureOptions {
    readonly order?: number;
}

/** Registers shared movement components and systems with an ECS world. */
export function createMovementFeature(options: MovementFeatureOptions = {}): FeatureDef {
    const order = options.order ?? 0;

    if (!Number.isFinite(order)) {
        throw new RangeError('Movement feature order must be finite.');
    }

    return createFeature({
        registerTypes(world: World): void {
            world.types
                .component(Position)
                .component(PreviousPosition)
                .component(Rotation)
                .component(PreviousRotation)
                .component(Velocity)
                .tag(FreeMovementTag);
        },

        registerSystems(world: World): void {
            world.systems
                .addUpdate(createPoseHistorySystem(), order)
                .addUpdate(createFreeMovementSystem(), order + 1)
                .addUpdate(createVelocityOrientationSystem(), order + 2);
        },
    });
}
