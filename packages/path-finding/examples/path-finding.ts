import { findPath } from '@forge-ecs/path-finding';

const warehouse = [
    [
        { to: 1, cost: 1 },
        { to: 2, cost: 3 },
    ],
    [{ to: 3, cost: 1 }],
    [{ to: 3, cost: 2 }],
    [],
];

for (const closed of [[], [1], [1, 2]]) {
    const route = findPath<number>(0, 3, (node) => {
        return warehouse[node]!.filter((edge) => {
            return !closed.includes(edge.to);
        });
    });

    console.log(closed, route);
}
