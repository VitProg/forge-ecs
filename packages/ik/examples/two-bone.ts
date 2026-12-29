import { createChain2D } from '../src/index.js';

const chain = createChain2D({
    base: { x: 0, y: 0 },
    baseDirection: { x: 1, y: 0 },
    segments: [
        { length: 1, minAngle: -Math.PI, maxAngle: Math.PI },
        { length: 1, minAngle: -Math.PI, maxAngle: Math.PI },
    ],
});

const target = { x: 1, y: 1 };
const result = chain.solve(target);

console.log(`Target: (${target.x}, ${target.y})`);
console.log(`Reached: ${result.reached}, error: ${result.error.toFixed(6)}`);
console.log(`Iterations: ${result.iterations}`);

for (let index = 0; index < chain.jointCount; index += 1) {
    const joint = chain.getJoint(index);

    console.log(`Joint ${index}: (${joint.x.toFixed(4)}, ${joint.y.toFixed(4)})`);
}
