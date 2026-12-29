import { all, component, createWorld, flatCodec } from '@forge-ecs/core';
import type { Codec, EntityGID } from '@forge-ecs/core';

interface FollowData {
    target: EntityGID;
}
const Follow = component<FollowData>(
    () => {
        throw new Error('Follow requires an explicit target');
    },
    {
        stableId: 'example.follow.v1',
        codec: {
            write(value, context) {
                return { target: context.encodeGid(value.target) };
            },
            read(raw, context) {
                if (typeof raw !== 'object' || raw === null || !('target' in raw)) {
                    throw new TypeError('Invalid follow snapshot');
                }

                return { target: context.decodeGid((raw as { target: unknown }).target) };
            },
        } satisfies Codec<FollowData>,
    },
);
const Name = component(
    () => {
        return { value: '' };
    },
    { stableId: 'example.name.v1', codec: flatCodec({ value: '' }) },
);

function makeWorld() {
    const ecs = createWorld();

    ecs.types.component(Follow)
        .component(Name);
    ecs.initialize();

    return ecs;
}
const source = makeWorld();
const target = source.newEntity()
    .set(Name, { value: 'target' });
const follower = source
    .newEntity()
    .set(Name, { value: 'follower' })
    .set(Follow, { target: target.gid });
const json = source.save();
const loaded = makeWorld();

loaded.load(json);
const restored = loaded.query(all(Follow))
    .one();

const restoredTarget = restored
    ? loaded.resolve(restored.read(Follow).target)
    : undefined;
const restoredName = restoredTarget?.read(Name).value;

if (!restored || restoredName !== 'target') {
    throw new Error('GID codec did not restore a link into the destination world');
}

let invalidRejected = false;

try {
    loaded.load('{"version":999}');
} catch {
    invalidRejected = restored.isAlive;
}

if (!invalidRejected || !follower.isAlive) {
    throw new Error('Invalid load mutated a live world');
}

source.dispose();
loaded.dispose();
console.log('snapshots: stable schemas, GID codec and pre-apply validation');
