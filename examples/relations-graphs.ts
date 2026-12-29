import {
    all,
    component,
    createWorld,
    reachableFrom,
    relation,
    relatedTo,
    withTarget,
} from '../src/index.js';

const Name = component(() => {
    return { value: '' };
});
const Links = relation({ many: true, onTargetDelete: 'remove' });
const ecs = createWorld();

ecs.types.component(Name)
    .relation(Links);
ecs.initialize();
const root = ecs.newEntity()
    .set(Name, { value: 'root' });
const branch = ecs.newEntity()
    .set(Name, { value: 'branch' });
const leaf = ecs.newEntity()
    .set(Name, { value: 'leaf' });

root.link(Links, branch)
    .link(Links, leaf);
branch.link(Links, leaf);

if (
    ecs.query(relatedTo(Links, leaf))
        .count() !== 2
) {
    throw new Error('Reverse edge query failed');
}

if (
    ecs.query(withTarget(Links, all(Name)))
        .count() !== 2
) {
    throw new Error('Target filter failed');
}

if (
    ecs.descendants(Links, root).length !== 2 ||
    ecs.query(reachableFrom(Links, root))
        .count() !== 2
) {
    throw new Error('Graph traversal did not deduplicate reachable nodes');
}

const path = ecs.findPath(Links, root, leaf);

if (path.length !== 2 || !ecs.hasPath(Links, root, leaf)) {
    throw new Error('BFS path failed');
}

leaf.destroy();

if (
    root.targets(Links).length !== 1 ||
    ecs.query(relatedTo(Links, leaf))
        .count() !== 0
) {
    throw new Error('Target cleanup policy failed');
}

ecs.dispose();
console.log('relations-graphs: edges, reverse query, BFS and target cleanup');
