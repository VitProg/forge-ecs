import { createChain2D, type Point2D, type SolveResult } from '../src/index.js';

const origin: Point2D = { x: 0, y: 0 };
const chain = createChain2D({
    base: origin,
    baseDirection: { x: 4, y: 0 },
    segments: [
        { length: 1, minAngle: -Math.PI / 2, maxAngle: Math.PI / 2 },
        { length: 1, minAngle: -Math.PI / 2, maxAngle: Math.PI / 2 },
    ],
});

const result: SolveResult = chain.solve(
    { x: 1, y: 1 },
    { maxIterations: 32, tolerance: 1e-5 },
);
const reached: boolean = result.reached;
const error: number = result.error;
const iterations: number = result.iterations;
const joint: Point2D = chain.getJoint(1);

void reached;
void error;
void iterations;
void joint;

// @ts-expect-error A point must include both coordinates.
const incompletePoint: Point2D = { x: 1 };

// @ts-expect-error Iteration limits must be numbers.
chain.solve(origin, { maxIterations: 'many' });
// @ts-expect-error Solve results expose a boolean reached flag.
const invalidReached: string = result.reached;

void incompletePoint;
void invalidReached;
