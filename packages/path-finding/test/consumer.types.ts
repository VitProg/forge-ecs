import { findPath } from '@forge-ecs/path-finding';

const adjacent = (n: number) => {
    return [{ to: n + 1, cost: 1, door: 'north' }];
};
const path = findPath(0 as number, 1, adjacent);

if (path.status === 'found') {
    path.edges[0]?.door.toLowerCase();
}
