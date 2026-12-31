import assert from 'node:assert/strict';
import test from 'node:test';
import { Container, Sprite, Texture } from 'pixi.js';
import { all, component, createWorld } from '@forge-ecs/core';
import {
    createPixiFeature,
    PixiSelectionClearRequest,
    PixiSelectionRequest,
    PixiView,
    PixiVisual,
} from '../dist/src/index.js';

const Position = component(() => {
    return { x: 0, y: 0, angle: 0 };
});

function setup() {
    const stage = new Container();
    const world = createWorld();

    world.types.component(Position);

    world.features.add(
        createPixiFeature({
            parent: stage,
            readTransform(entity) {
                const position = entity.tryGet(Position);

                if (!position) {
                    return undefined;
                }

                return { x: position.x, y: position.y, rotation: position.angle };
            },
        }),
    );
    world.initialize();

    return { stage, world };
}
function addView(world, root, destroy) {
    return (
        world.newEntity()
            .set(Position, { x: 3, y: 7, angle: 1.25 })
            .set(PixiVisual, {
                create: () => {
                    return root;
                },
                ...(destroy ? { destroy } : {}),
            })
    );
}

test('creates and synchronizes a view and removes it when the component is deleted', () => {
    const { stage, world } = setup();
    const root = new Container();
    const entity = addView(world, root);

    world.render(0);
    assert.equal(stage.children[0], root);
    assert.equal(root.x, 3);
    assert.equal(root.y, 7);
    assert.equal(root.rotation, 1.25);
    assert.equal(entity.delete(PixiView), true);
    assert.equal(stage.children.length, 0);
    assert.equal(root.destroyed, true);
    world.dispose();
});

test('typed bindings synchronize ordinary component position, rotation, and scale', () => {
    const stage = new Container();
    const world = createWorld();
    const BoundPosition = component(() => {
        return { x: 0, y: 0 };
    });
    const BoundRotation = component(() => {
        return { angle: 0 };
    });
    const BoundScale = component(() => {
        return { x: 1, y: 1 };
    });

    world.types.component(BoundPosition)
        .component(BoundRotation)
        .component(BoundScale);
    world.features.add(
        createPixiFeature({
            parent: stage,
            position: BoundPosition,
            rotation: BoundRotation,
            scale: BoundScale,
        }),
    );
    world.initialize();

    const root = new Container();

    world.newEntity()
        .set(BoundPosition, { x: 5, y: 8 })
        .set(BoundRotation, { angle: 0.75 })
        .set(BoundScale, { x: 2, y: 3 })
        .set(PixiVisual, {
            create: () => {
                return root;
            },
        });
    world.render(0);

    assert.equal(root.x, 5);
    assert.equal(root.y, 8);
    assert.equal(root.rotation, 0.75);
    assert.equal(root.scale.x, 2);
    assert.equal(root.scale.y, 3);
    world.dispose();
});

test('entity destruction, reset, and world disposal release live roots', () => {
    for (const remove of ['destroy', 'reset', 'dispose']) {
        const { stage, world } = setup();
        const root = new Container();
        const entity = addView(world, root);

        world.render(0);

        if (remove === 'destroy') {
            entity.destroy();
        } else if (remove === 'reset') {
            world.reset();
        } else {
            world.dispose();
        }

        assert.equal(root.destroyed, true, `${remove} destroys Pixi root`);
        assert.equal(stage.children.length, 0, `${remove} detaches Pixi root`);
        world.dispose();
    }
});

test('entity clone and copy recreate independent Pixi roots without taking original ownership', () => {
    const { stage, world } = setup();
    const roots = [];
    const original = world.newEntity()
        .set(Position, { x: 2, y: 4, angle: 0 })
        .set(PixiVisual, {
            create: () => {
                const root = new Container();

                roots.push(root);

                return root;
            },
        });

    world.render(0);
    const originalRoot = original.read(PixiView).root;
    const cloned = original.clone();
    const copied = world.newEntity()
        .copyFrom(original);

    assert.equal(cloned.read(PixiView).root, undefined);
    assert.equal(copied.read(PixiView).root, undefined);
    assert.equal(originalRoot.destroyed, false);

    world.render(0);
    assert.equal(roots.length, 3);
    assert.notEqual(cloned.read(PixiView).root, originalRoot);
    assert.notEqual(copied.read(PixiView).root, originalRoot);
    assert.equal(stage.children.length, 3);

    cloned.destroy();
    assert.equal(roots[1].destroyed, true);
    assert.equal(originalRoot.destroyed, false);
    assert.equal(stage.children.length, 2);

    copied.destroy();
    assert.equal(roots[2].destroyed, true);
    assert.equal(originalRoot.destroyed, false);
    original.destroy();
    assert.equal(originalRoot.destroyed, true);
    world.dispose();
});

test('snapshot rebind recreates runtime views from serializable prefab identifiers', () => {
    const stage = new Container();
    const world = createWorld();
    const SnapshotPosition = component(
        () => {
            return { x: 0, y: 0 };
        },
        {
            name: 'test.snapshot-position',
            stableId: '@forge-ecs/pixi-test/snapshot-position@1',
        },
    );
    const VisualPrefab = component(
        () => {
            return { prefabId: 'marker' };
        },
        {
            name: 'test.visual-prefab',
            stableId: '@forge-ecs/pixi-test/visual-prefab@1',
        },
    );
    const roots = [];
    const prefabFactories = {
        marker() {
            const root = new Sprite(Texture.WHITE);

            roots.push(root);

            return root;
        },
    };

    world.types.component(VisualPrefab);
    world.features.add(
        createPixiFeature({
            parent: stage,
            position: SnapshotPosition,
        }),
    );
    world.initialize();

    const entity = world.newEntity()
        .set(SnapshotPosition, { x: 4, y: 7 })
        .set(VisualPrefab, { prefabId: 'marker' })
        .set(PixiVisual, {
            create: () => {
                return prefabFactories.marker();
            },
        });

    world.render(0);
    const originalRoot = entity.read(PixiView).root;

    assert.ok(originalRoot);
    assert.equal(originalRoot.listenerCount('pointerdown'), 1);

    world.query(all(PixiView))
        .forEach((current) => {
            current.delete(PixiView);
        });
    world.query(all(PixiVisual))
        .forEach((current) => {
            current.delete(PixiVisual);
        });

    assert.equal(originalRoot.destroyed, true);
    assert.equal(originalRoot.listenerCount('pointerdown'), 0);
    assert.equal(Texture.WHITE.destroyed, false);

    const snapshot = world.save();

    world.load(snapshot);
    const rebindVisuals = () => {
        world.query(all(SnapshotPosition, VisualPrefab))
            .forEach((current) => {
                const prefabId = current.read(VisualPrefab).prefabId;
                const factory = prefabFactories[prefabId];

                assert.ok(factory, `unknown prefab identifier ${prefabId}`);
                current.set(PixiVisual, {
                    create: () => {
                        return factory();
                    },
                });
            });
    };

    rebindVisuals();
    world.render(0);

    const restoredEntity = world.query(all(SnapshotPosition, VisualPrefab))
        .first();
    const restoredRoot = restoredEntity?.read(PixiView).root;

    assert.ok(restoredEntity);
    assert.ok(restoredRoot);
    assert.notEqual(restoredRoot, originalRoot);
    assert.equal(restoredRoot.x, 4);
    assert.equal(restoredRoot.y, 7);
    assert.equal(restoredRoot.listenerCount('pointerdown'), 1);
    assert.equal(stage.children.length, 1);
    assert.equal(Texture.WHITE.destroyed, false);

    restoredEntity.destroy();
    assert.equal(restoredRoot.destroyed, true);
    assert.equal(restoredRoot.listenerCount('pointerdown'), 0);
    assert.equal(Texture.WHITE.destroyed, false);
    world.dispose();
});

test('uses optional model cleanup and preserves shared Sprite texture ownership', () => {
    const { stage, world } = setup();
    let customCleanup = 0;
    const customRoot = new Container();
    const customEntity = addView(world, customRoot, (root) => {
        customCleanup++;
        root.removeFromParent();
        root.destroy({ children: true });
    });
    const sprite = new Sprite(Texture.WHITE);
    const sharedTexture = sprite.texture;
    const spriteEntity = addView(world, sprite);

    world.render(0);
    customEntity.destroy();
    spriteEntity.destroy();
    assert.equal(customCleanup, 1);
    assert.equal(stage.children.length, 0);
    assert.equal(sprite.destroyed, true);
    assert.equal(sharedTexture.destroyed, false);
    world.dispose();
});

test('rolls back a model when attaching it to the supplied parent fails', () => {
    const parent = new Container();

    parent.addChild = () => {
        throw new Error('attach failed');
    };
    const world = createWorld();

    world.types.component(Position);

    world.features.add(
        createPixiFeature({
            parent,
            readTransform(entity) {
                const position = entity.tryGet(Position);

                return position ? { x: position.x, y: position.y } : undefined;
            },
        }),
    );
    world.initialize();
    const root = new Container();
    let cleanup = 0;

    world.newEntity()
        .set(Position, { x: 0, y: 0, angle: 0 })
        .set(PixiVisual, {
            create: () => {
                return root;
            },
            destroy: (value) => {
                cleanup++;
                value.destroy();
            },
        });
    assert.throws(() => {
        return world.render(0);
    }, /attach failed/);
    assert.equal(cleanup, 1);
    assert.equal(root.destroyed, true);
    world.dispose();
});

test('rolls back factory-tracked objects when model construction throws', () => {
    const { world } = setup();
    const partial = new Container();
    let cleanup = 0;

    world.newEntity()
        .set(Position, { x: 0, y: 0, angle: 0 })
        .set(PixiVisual, {
            create: (_entity, scope) => {
                scope.track(partial, (root) => {
                    cleanup++;
                    root.destroy();
                });

                throw new Error('model construction failed');
            },
        });

    assert.throws(() => {
        return world.render(0);
    }, /model construction failed/);
    assert.equal(cleanup, 1);
    assert.equal(partial.destroyed, true);
    world.dispose();
});

test('emits exact EntityGID selection requests and unregisters the Pixi listener on cleanup', () => {
    const stage = new Container();
    const world = createWorld();

    world.types.component(Position);
    const received = [];

    world.features.add(
        createPixiFeature({
            parent: stage,
            readTransform(entity) {
                const position = entity.tryGet(Position);

                return position ? { x: position.x, y: position.y } : undefined;
            },
        }),
    );
    world.systems.addEventReceiver(PixiSelectionRequest, (request) => {
        received.push(request.target);
    });
    world.initialize();
    const root = new Container();
    const entity = addView(world, root);

    world.render(0);
    assert.equal(root.eventMode, 'static');
    assert.equal(root.listenerCount('pointerdown'), 1);
    root.emit('pointerdown', {});
    world.update(0);

    assert.equal(received.length, 1);
    assert.equal(received[0], entity.gid);
    assert.equal(world.resolve(received[0]), entity);

    entity.delete(PixiView);
    assert.equal(root.listenerCount('pointerdown'), 0);
    world.dispose();
});

test('tap selection suppresses drags and clears only an explicit background target', () => {
    const stage = new Container();
    const originalEventMode = stage.eventMode;
    const world = createWorld();
    const received = [];
    const cleared = [];

    world.types.component(Position);

    world.features.add(
        createPixiFeature({
            parent: stage,
            readTransform: () => {
                return { x: 0, y: 0 };
            },
            selection: {
                gesture: { mode: 'tap', movementThresholdPx: 5 },
                backgroundTarget: stage,
            },
        }),
    );
    world.systems.addEventReceiver(PixiSelectionRequest, (request) => {
        received.push(request.target);
    });
    world.systems.addEventReceiver(PixiSelectionClearRequest, () => {
        cleared.push(true);
    });
    world.initialize();
    const root = new Container();
    const entity = addView(world, root);

    world.render(0);

    root.emit('pointerdown', { pointerId: 3, global: { x: 1, y: 1 } });
    root.emit('pointermove', { pointerId: 3, global: { x: 7, y: 1 } });
    root.emit('pointerup', { pointerId: 3, global: { x: 1, y: 1 } });
    root.emit('pointerdown', { pointerId: 4, global: { x: 1, y: 1 } });
    root.emit('pointercancel', { pointerId: 4, global: { x: 1, y: 1 } });
    root.emit('pointerup', { pointerId: 4, global: { x: 1, y: 1 } });
    root.emit('pointerdown', { pointerId: 7, global: { x: 1, y: 1 } });
    root.emit('pointerupoutside', { pointerId: 7, global: { x: 1, y: 1 } });
    root.emit('pointerdown', { pointerId: 8, global: { x: 3, y: 3 } });
    root.emit('pointerup', { pointerId: 8, global: { x: 7, y: 3 } });
    stage.emit('pointerdown', { pointerId: 5, global: { x: 2, y: 2 }, target: root });
    stage.emit('pointerup', { pointerId: 5, global: { x: 2, y: 2 }, target: root });
    stage.emit('pointerdown', { pointerId: 6, global: { x: 2, y: 2 }, target: stage });
    stage.emit('pointerup', { pointerId: 6, global: { x: 2, y: 2 }, target: stage });
    world.update(0);

    assert.deepEqual(received, [entity.gid]);
    assert.deepEqual(cleared, [true]);
    assert.equal(stage.eventMode, originalEventMode);
    assert.equal(stage.listenerCount('pointerdown'), 1);
    world.dispose();
    assert.equal(stage.listenerCount('pointerdown'), 0);
    assert.equal(root.listenerCount('pointerdown'), 0);
    assert.equal(entity.isAlive, false);
});

test('rejects a factory returning a root already owned by another view without destroying it', () => {
    const { stage, world } = setup();
    const sharedRoot = new Container();
    const first = addView(world, sharedRoot);
    const second = addView(world, sharedRoot);

    assert.throws(() => {
        return world.render(0);
    }, /unattached root/);

    assert.equal(first.has(PixiView), true);
    assert.equal(second.has(PixiView), false);
    assert.equal(sharedRoot.destroyed, false);
    assert.equal(stage.children[0], sharedRoot);

    first.destroy();
    assert.equal(sharedRoot.destroyed, true);
    world.dispose();
});

test('deduplicates tracked ancestor and descendant roots during factory rollback', () => {
    const { world } = setup();
    const parent = new Container();
    const child = new Container();

    parent.addChild(child);
    let parentCleanup = 0;
    let childCleanup = 0;

    world.newEntity()
        .set(Position, { x: 0, y: 0, angle: 0 })
        .set(PixiVisual, {
            create: (_entity, scope) => {
                scope.track(parent, (root) => {
                    parentCleanup++;
                    root.destroy({ children: true });
                });
                scope.track(child, () => {
                    childCleanup++;
                });

                throw new Error('partial tree failed');
            },
        });

    assert.throws(() => {
        return world.render(0);
    }, /partial tree failed/);
    assert.equal(parentCleanup, 1);
    assert.equal(childCleanup, 0);
    assert.equal(parent.destroyed, true);
    assert.equal(child.destroyed, true);
    world.dispose();
});

test('falls back to Pixi destruction when an optional custom cleanup throws', () => {
    const { stage, world } = setup();
    const root = new Container();
    const entity = addView(world, root, () => {
        throw new Error('custom cleanup failed');
    });

    world.render(0);
    assert.throws(() => {
        return entity.delete(PixiView);
    }, AggregateError);
    assert.equal(root.destroyed, true);
    assert.equal(stage.children.length, 0);
    world.dispose();
});
