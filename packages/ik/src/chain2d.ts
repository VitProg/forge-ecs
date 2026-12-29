import {
    MAX_CHAIN_SEGMENTS,
    MAX_SOLVER_ITERATIONS,
    type Chain2D,
    type CreateChain2DOptions,
    type Point2D,
    type SolveOptions,
    type SolveResult,
} from './types.js';

const DEFAULT_MAX_ITERATIONS = 24;
const DEFAULT_TOLERANCE = 1e-4;
const HALF_TURN = Math.PI;
const FULL_TURN = Math.PI * 2;
const MAX_COORDINATE = Number.MAX_SAFE_INTEGER;

/** Creates a fixed-size FABRIK chain with signed relative angle limits. */
export function createChain2D(options: CreateChain2DOptions): Chain2D {
    if (options === null || typeof options !== 'object') {
        throw new TypeError('Chain options must be an object.');
    }

    const initialBase = copyPoint(options.base, 'Base');
    const direction = copyPoint(options.baseDirection, 'Base direction');
    const directionLength = Math.hypot(direction.x, direction.y);

    if (directionLength === 0) {
        throw new RangeError('Base direction must have non-zero length.');
    }

    if (!Array.isArray(options.segments)) {
        throw new TypeError('Segments must be an array.');
    }

    if (options.segments.length > MAX_CHAIN_SEGMENTS) {
        throw new RangeError(
            `A chain can contain at most ${MAX_CHAIN_SEGMENTS} segments.`,
        );
    }

    const segmentCount = options.segments.length;
    const lengths = new Float64Array(segmentCount);
    const minAngles = new Float64Array(segmentCount);
    const maxAngles = new Float64Array(segmentCount);
    const absoluteAngles = new Float64Array(segmentCount);
    const fallbackDirections = new Float64Array(segmentCount * 2);
    const positions = new Float64Array((segmentCount + 1) * 2);
    const workingPositions = new Float64Array((segmentCount + 1) * 2);
    const baseAngle = Math.atan2(
        direction.y / directionLength,
        direction.x / directionLength,
    );
    let totalLength = 0;

    for (let index = 0; index < segmentCount; index += 1) {
        const segment = options.segments[index];

        if (segment === undefined || segment === null || typeof segment !== 'object') {
            throw new TypeError(`Segment ${index} must be an object.`);
        }

        const length = validateCoordinate(segment.length, `Segment ${index} length`);
        const minAngle = validateAngle(segment.minAngle, `Segment ${index} minAngle`);
        const maxAngle = validateAngle(segment.maxAngle, `Segment ${index} maxAngle`);

        if (length <= 0) {
            throw new RangeError(`Segment ${index} length must be positive.`);
        }

        if (minAngle < -HALF_TURN || maxAngle > HALF_TURN || minAngle > maxAngle) {
            throw new RangeError(
                `Segment ${index} angle limits must be ordered within [-π, π].`,
            );
        }

        totalLength += length;

        if (!Number.isFinite(totalLength)) {
            throw new RangeError('The sum of segment lengths must be finite.');
        }

        lengths[index] = length;
        minAngles[index] = minAngle;
        maxAngles[index] = maxAngle;
    }

    let baseX = initialBase.x;
    let baseY = initialBase.y;

    const resetPose = (): void => {
        workingPositions[0] = baseX;
        workingPositions[1] = baseY;
        let previousAngle = baseAngle;

        for (let index = 0; index < segmentCount; index += 1) {
            const relativeAngle = clamp(
                0,
                readNumber(minAngles, index),
                readNumber(maxAngles, index),
            );
            const absoluteAngle = previousAngle + relativeAngle;
            const parentOffset = index * 2;
            const childOffset = parentOffset + 2;

            workingPositions[childOffset] =
                readNumber(workingPositions, parentOffset) +
                readNumber(lengths, index) * Math.cos(absoluteAngle);
            workingPositions[childOffset + 1] =
                readNumber(workingPositions, parentOffset + 1) +
                readNumber(lengths, index) * Math.sin(absoluteAngle);
            absoluteAngles[index] = absoluteAngle;
            fallbackDirections[parentOffset] = Math.cos(absoluteAngle);
            fallbackDirections[parentOffset + 1] = Math.sin(absoluteAngle);
            previousAngle = absoluteAngle;
        }

        if (!hasRepresentableLengths(workingPositions)) {
            throw new RangeError(
                'The configured link lengths cannot be represented at this base position.',
            );
        }

        positions.set(workingPositions);
    };

    const hasRepresentableLengths = (pose: Float64Array): boolean => {
        for (let jointIndex = 0; jointIndex <= segmentCount; jointIndex += 1) {
            const jointOffset = jointIndex * 2;
            const x = readNumber(pose, jointOffset);
            const y = readNumber(pose, jointOffset + 1);

            if (Math.abs(x) > MAX_COORDINATE || Math.abs(y) > MAX_COORDINATE) {
                return false;
            }
        }

        for (let index = 0; index < segmentCount; index += 1) {
            const parentOffset = index * 2;
            const childOffset = parentOffset + 2;
            const distance = Math.hypot(
                readNumber(pose, childOffset) - readNumber(pose, parentOffset),
                readNumber(pose, childOffset + 1) - readNumber(pose, parentOffset + 1),
            );
            const expectedLength = readNumber(lengths, index);
            const maximumError = expectedLength * 1e-8;

            if (
                !Number.isFinite(distance) ||
                distance === 0 ||
                Math.abs(distance - expectedLength) > maximumError
            ) {
                return false;
            }
        }

        return true;
    };

    const rememberDirections = (pose: Float64Array): void => {
        for (let index = 0; index < segmentCount; index += 1) {
            const parentOffset = index * 2;
            const childOffset = parentOffset + 2;
            const deltaX = readNumber(pose, childOffset) - readNumber(pose, parentOffset);
            const deltaY =
                readNumber(pose, childOffset + 1) - readNumber(pose, parentOffset + 1);
            const distance = Math.hypot(deltaX, deltaY);

            if (distance > 0) {
                fallbackDirections[parentOffset] = deltaX / distance;
                fallbackDirections[parentOffset + 1] = deltaY / distance;
                absoluteAngles[index] = Math.atan2(deltaY, deltaX);
            } else {
                fallbackDirections[parentOffset] = Math.cos(
                    readNumber(absoluteAngles, index),
                );
                fallbackDirections[parentOffset + 1] = Math.sin(
                    readNumber(absoluteAngles, index),
                );
            }
        }
    };

    const runBackwardPass = (pose: Float64Array, target: Point2D): void => {
        const finalOffset = segmentCount * 2;

        pose[finalOffset] = target.x;
        pose[finalOffset + 1] = target.y;

        for (let index = segmentCount - 1; index >= 0; index -= 1) {
            const parentOffset = index * 2;
            const childOffset = parentOffset + 2;
            let deltaX = readNumber(pose, parentOffset) - readNumber(pose, childOffset);
            let deltaY =
                readNumber(pose, parentOffset + 1) - readNumber(pose, childOffset + 1);
            let distance = Math.hypot(deltaX, deltaY);

            if (distance === 0) {
                deltaX = -readNumber(fallbackDirections, parentOffset);
                deltaY = -readNumber(fallbackDirections, parentOffset + 1);
                distance = 1;
            }

            pose[parentOffset] =
                readNumber(pose, childOffset) +
                (deltaX / distance) * readNumber(lengths, index);
            pose[parentOffset + 1] =
                readNumber(pose, childOffset + 1) +
                (deltaY / distance) * readNumber(lengths, index);
        }
    };

    const runForwardPass = (pose: Float64Array): void => {
        pose[0] = baseX;
        pose[1] = baseY;
        let previousAngle = baseAngle;

        for (let index = 0; index < segmentCount; index += 1) {
            const parentOffset = index * 2;
            const childOffset = parentOffset + 2;
            let deltaX = readNumber(pose, childOffset) - readNumber(pose, parentOffset);
            let deltaY =
                readNumber(pose, childOffset + 1) - readNumber(pose, parentOffset + 1);
            let distance = Math.hypot(deltaX, deltaY);

            if (distance === 0) {
                deltaX = readNumber(fallbackDirections, parentOffset);
                deltaY = readNumber(fallbackDirections, parentOffset + 1);
                distance = 1;
            }

            const candidateAngle = Math.atan2(deltaY / distance, deltaX / distance);
            const relativeAngle = chooseEquivalentAngle(
                candidateAngle - previousAngle,
                readNumber(minAngles, index),
                readNumber(maxAngles, index),
            );
            const constrainedRelativeAngle = clamp(
                relativeAngle,
                readNumber(minAngles, index),
                readNumber(maxAngles, index),
            );
            const absoluteAngle = previousAngle + constrainedRelativeAngle;

            pose[childOffset] =
                readNumber(pose, parentOffset) +
                readNumber(lengths, index) * Math.cos(absoluteAngle);
            pose[childOffset + 1] =
                readNumber(pose, parentOffset + 1) +
                readNumber(lengths, index) * Math.sin(absoluteAngle);
            absoluteAngles[index] = absoluteAngle;
            fallbackDirections[parentOffset] = Math.cos(absoluteAngle);
            fallbackDirections[parentOffset + 1] = Math.sin(absoluteAngle);
            previousAngle = absoluteAngle;
        }
    };

    const chain: Chain2D = {
        get base(): Point2D {
            return { x: baseX, y: baseY };
        },
        get jointCount(): number {
            return segmentCount + 1;
        },
        get segmentCount(): number {
            return segmentCount;
        },
        setBase(nextBase: Point2D): void {
            const copiedBase = copyPoint(nextBase, 'Base');
            const deltaX = copiedBase.x - baseX;
            const deltaY = copiedBase.y - baseY;

            workingPositions.set(positions);

            for (let index = 0; index <= segmentCount; index += 1) {
                workingPositions[index * 2] = readNumber(positions, index * 2) + deltaX;
                workingPositions[index * 2 + 1] =
                    readNumber(positions, index * 2 + 1) + deltaY;

                if (
                    !Number.isFinite(readNumber(workingPositions, index * 2)) ||
                    !Number.isFinite(readNumber(workingPositions, index * 2 + 1))
                ) {
                    throw new RangeError(
                        'Moving the base would exceed finite coordinate range.',
                    );
                }
            }

            if (!hasRepresentableLengths(workingPositions)) {
                throw new RangeError(
                    'Moving the base would make a link length unrepresentable.',
                );
            }

            positions.set(workingPositions);
            baseX = copiedBase.x;
            baseY = copiedBase.y;
        },
        getJoint(index: number): Point2D {
            if (!Number.isSafeInteger(index) || index < 0 || index > segmentCount) {
                throw new RangeError(
                    `Joint index must be an integer from 0 through ${segmentCount}.`,
                );
            }

            return {
                x: readNumber(positions, index * 2),
                y: readNumber(positions, index * 2 + 1),
            };
        },
        resetPose,
        solve(target: Point2D, solveOptions?: SolveOptions): SolveResult {
            const copiedTarget = copyPoint(target, 'Target');
            const solverOptions = readSolveOptions(solveOptions);

            if (segmentCount === 0) {
                const error = Math.hypot(copiedTarget.x - baseX, copiedTarget.y - baseY);

                return {
                    reached: error <= solverOptions.tolerance,
                    error,
                    iterations: 0,
                };
            }

            const finalOffset = segmentCount * 2;

            workingPositions.set(positions);
            let error = Math.hypot(
                readNumber(workingPositions, finalOffset) - copiedTarget.x,
                readNumber(workingPositions, finalOffset + 1) - copiedTarget.y,
            );
            let iterations = 0;

            while (
                error > solverOptions.tolerance &&
                iterations < solverOptions.maxIterations
            ) {
                rememberDirections(workingPositions);
                runBackwardPass(workingPositions, copiedTarget);
                runForwardPass(workingPositions);
                iterations += 1;
                error = Math.hypot(
                    readNumber(workingPositions, finalOffset) - copiedTarget.x,
                    readNumber(workingPositions, finalOffset + 1) - copiedTarget.y,
                );
            }

            if (!hasRepresentableLengths(workingPositions)) {
                throw new RangeError(
                    'The solved link pose cannot be represented at this coordinate scale.',
                );
            }

            positions.set(workingPositions);

            return {
                reached: error <= solverOptions.tolerance,
                error,
                iterations,
            };
        },
    };

    resetPose();

    return chain;
}

function readNumber(values: Float64Array, index: number): number {
    const value = values[index];

    if (value === undefined) {
        throw new RangeError('Internal solver buffer index is out of bounds.');
    }

    return value;
}
function copyPoint(point: Point2D, label: string): Point2D {
    if (point === null || typeof point !== 'object') {
        throw new TypeError(`${label} must be a point object.`);
    }

    const x = validateCoordinate(point.x, `${label} x`);
    const y = validateCoordinate(point.y, `${label} y`);

    return { x, y };
}

function validateCoordinate(value: number, label: string): number {
    if (!Number.isFinite(value) || Math.abs(value) > MAX_COORDINATE) {
        throw new RangeError(
            `${label} must be finite and within the safe coordinate range.`,
        );
    }

    return value;
}

function validateAngle(value: number, label: string): number {
    if (!Number.isFinite(value)) {
        throw new RangeError(`${label} must be finite.`);
    }

    return value;
}

function readSolveOptions(options: SolveOptions | undefined): {
    maxIterations: number;
    tolerance: number;
} {
    if (options !== undefined && (options === null || typeof options !== 'object')) {
        throw new TypeError('Solve options must be an object.');
    }

    const maxIterations = options?.maxIterations ?? DEFAULT_MAX_ITERATIONS;
    const tolerance = options?.tolerance ?? DEFAULT_TOLERANCE;

    if (
        !Number.isSafeInteger(maxIterations) ||
        maxIterations < 1 ||
        maxIterations > MAX_SOLVER_ITERATIONS
    ) {
        throw new RangeError(
            `maxIterations must be an integer from 1 through ${MAX_SOLVER_ITERATIONS}.`,
        );
    }

    if (!Number.isFinite(tolerance) || tolerance < 0 || tolerance > MAX_COORDINATE) {
        throw new RangeError('tolerance must be finite and non-negative.');
    }

    return { maxIterations, tolerance };
}

function normalizeSignedAngle(angle: number): number {
    let normalized = (angle + HALF_TURN) % FULL_TURN;

    if (normalized < 0) {
        normalized += FULL_TURN;
    }

    return normalized - HALF_TURN;
}

function chooseEquivalentAngle(angle: number, minimum: number, maximum: number): number {
    const normalized = normalizeSignedAngle(angle);

    if (normalized === -HALF_TURN && minimum >= 0) {
        return HALF_TURN;
    }

    if (normalized === -HALF_TURN && maximum < 0) {
        return -HALF_TURN;
    }

    return normalized;
}

function clamp(value: number, minimum: number, maximum: number): number {
    return Math.min(maximum, Math.max(minimum, value));
}
