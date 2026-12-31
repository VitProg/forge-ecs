import assert from 'node:assert/strict';
import test from 'node:test';
import { all, component, createWorld } from '@forge-ecs/core';
import { BatchedMesh3D, Container3D, CubeGeometry, FlatMaterial, Mesh3D } from '@pixi/3d';
import {
    createPixi3DBatchSlotPool,
    createPixi3DFeature,
    interpolatePixi3DPose,
    mapLogicalXYToWorldXZ,
    markPixi3DDirty,
    planarAngleToYaw,
    Pixi3DBatchSlot,
    Pixi3DDynamic,
    Pixi3DSelectionClearRequest,
    Pixi3DSelectionRequest,
    Pixi3DVisible,
    Pixi3DView,
    Pixi3DVisual,
    setPixi3DBatchSlot,
    setPixi3DVisible,
    shortestYawDelta,
} from '../dist/src/index.js';

const CurrentPose = component(() => {
    return {
        x: 0,
        y: 0,
        height: 0,
        yaw: 0,
        pitch: 0,
        roll: 0,
        scaleX: 1,
        scaleY: 1,
        scaleZ: 1,
    };
});
const PreviousPose = component(() => {
    return {
        x: 0,
        y: 0,
        height: 0,
        yaw: 0,
        pitch: 0,
        roll: 0,
        scaleX: 1,
        scaleY: 1,
        scaleZ: 1,
    };
});

function poseRecord(pose) {
    const scale =
        typeof pose.scale === 'number'
            ? { x: pose.scale, y: pose.scale, z: pose.scale }
            : (pose.scale ?? { x: 1, y: 1, z: 1 });

    return {
        x: pose.x,
        y: pose.y,
        height: pose.height ?? 0,
        yaw: pose.yaw ?? 0,
        pitch: pose.pitch ?? 0,
        roll: pose.roll ?? 0,
        scaleX: scale.x,
        scaleY: scale.y,
        scaleZ: scale.z,
    };
}

function readPose(entity, definition = CurrentPose) {
    const pose = entity.tryGet(definition);

    if (!pose) {
        return undefined;
    }

    return {
        x: pose.x,
        y: pose.y,
        height: pose.height,
        yaw: pose.yaw,
        pitch: pose.pitch,
        roll: pose.roll,
        scale: { x: pose.scaleX, y: pose.scaleY, z: pose.scaleZ },
    };
}

function setup(options = {}, configureWorld) {
    const parent = new Container3D();
    const alpha = { value: 0.5 };
    const world = createWorld();

    world.types.component(CurrentPose)
        .component(PreviousPose);
    world.features.add(
        createPixi3DFeature({
            parent,
            readPose(entity) {
                return readPose(entity);
            },
            readPreviousPose(entity) {
                return readPose(entity, PreviousPose);
            },
            getAlpha() {
                return alpha.value;
            },
            mapPose: mapLogicalXYToWorldXZ,
            ...options,
        }),
    );
    configureWorld?.(world);
    world.initialize();

    return { alpha, parent, world };
}

function addRoot(world, root, current, previous = current) {
    return (
        world.newEntity()
            .set(CurrentPose, poseRecord(current))
            .set(PreviousPose, poseRecord(previous))
            .set(Pixi3DVisual, {
                create: () => {
                    return root;
                },
            })
    );
}

test('imports and creates 3D roots without a renderer and releases only the instance', () => {
    const { parent, world } = setup();
    const geometry = new CubeGeometry();
    const material = new FlatMaterial();
    const mesh = new Mesh3D({ geometry, material });
    const entity = addRoot(world, mesh, { x: 2, y: 3, height: 1, yaw: 0 });

    world.render(0);
    assert.equal(parent.children[0], mesh);
    assert.equal(entity.has(Pixi3DView), true);
    const copiedView = entity.clone(Pixi3DView);

    assert.equal(copiedView.read(Pixi3DView).root, undefined);
    assert.equal(mesh.destroyed, false);
    copiedView.destroy();

    entity.destroy();
    assert.equal(mesh.destroyed, true);
    assert.equal(material.destroyed, false);
    assert.equal(parent.children.length, 0);
    world.dispose();
    geometry.destroy();
    material.destroy();
    parent.destroy();
});

test('snapshot rebind recreates direct roots from serializable prefab identifiers', () => {
    const parent = new Container3D();
    const world = createWorld();
    const SnapshotPosition = component(
        () => {
            return { x: 0, y: 0 };
        },
        {
            name: 'test.snapshot-position-3d',
            stableId: '@forge-ecs/pixi-3d-test/snapshot-position@1',
        },
    );
    const VisualPrefab = component(
        () => {
            return { prefabId: 'block' };
        },
        {
            name: 'test.visual-prefab-3d',
            stableId: '@forge-ecs/pixi-3d-test/visual-prefab@1',
        },
    );
    const geometry = new CubeGeometry();
    const material = new FlatMaterial();
    const roots = [];
    const prefabFactories = {
        block() {
            const root = new Mesh3D({ geometry, material });

            roots.push(root);

            return root;
        },
    };

    world.types.component(VisualPrefab);
    world.features.add(
        createPixi3DFeature({
            parent,
            position: SnapshotPosition,
            plane: 'xz',
        }),
    );
    world.initialize();

    const entity = world.newEntity()
        .set(SnapshotPosition, { x: 4, y: 7 })
        .set(VisualPrefab, { prefabId: 'block' })
        .set(Pixi3DVisual, {
            create: () => {
                return prefabFactories.block();
            },
        });

    world.render(0);
    const originalRoot = entity.read(Pixi3DView).root;

    assert.ok(originalRoot);
    assert.equal(originalRoot.position.x, 4);
    assert.equal(originalRoot.position.z, 7);
    assert.equal(originalRoot.listenerCount('pointerdown'), 1);

    world.query(all(Pixi3DView))
        .forEach((current) => {
            current.delete(Pixi3DView);
        });
    world.query(all(Pixi3DVisual))
        .forEach((current) => {
            current.delete(Pixi3DVisual);
        });

    assert.equal(originalRoot.destroyed, true);
    assert.equal(originalRoot.listenerCount('pointerdown'), 0);
    assert.equal(material.destroyed, false);
    assert.equal(parent.children.length, 0);

    const snapshot = world.save();

    world.load(snapshot);
    const rebindVisuals = () => {
        world.query(all(SnapshotPosition, VisualPrefab))
            .forEach((current) => {
                const prefabId = current.read(VisualPrefab).prefabId;
                const factory = prefabFactories[prefabId];

                assert.ok(factory, `unknown prefab identifier ${prefabId}`);
                current.set(Pixi3DVisual, {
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
    const restoredRoot = restoredEntity?.read(Pixi3DView).root;

    assert.ok(restoredEntity);
    assert.ok(restoredRoot);
    assert.notEqual(restoredRoot, originalRoot);
    assert.equal(restoredRoot.position.x, 4);
    assert.equal(restoredRoot.position.z, 7);
    assert.equal(restoredRoot.listenerCount('pointerdown'), 1);
    assert.equal(parent.children.length, 1);
    assert.equal(restoredRoot.geometry, geometry);
    assert.equal(restoredRoot.material, material);
    assert.equal(material.destroyed, false);

    restoredEntity.destroy();
    assert.equal(restoredRoot.destroyed, true);
    assert.equal(restoredRoot.listenerCount('pointerdown'), 0);
    assert.equal(material.destroyed, false);
    world.dispose();
    geometry.destroy();
    material.destroy();
    parent.destroy();
});

test('maps logical XY to world XZ and interpolates yaw over the short arc', () => {
    const mapped = mapLogicalXYToWorldXZ({ x: 4, y: 9, height: 3 });
    const previous = { x: 0, y: 2, height: 1, yaw: Math.PI - 0.1 };
    const current = { x: 10, y: 8, height: 5, yaw: -Math.PI + 0.1 };
    const middle = interpolatePixi3DPose(previous, current, 0.5);

    assert.deepEqual(mapped, { x: 4, y: 3, z: 9 });
    assert.equal(middle.x, 5);
    assert.equal(middle.y, 5);
    assert.equal(middle.height, 3);
    assert.ok(Math.abs(Math.abs(middle.yaw ?? 0) - Math.PI) < 1e-10);
    assert.ok(Math.abs(shortestYawDelta(previous.yaw, current.yaw) - 0.2) < 1e-10);

    const directions = [
        { angle: 0, expectedX: 1, expectedZ: 0 },
        { angle: Math.PI / 2, expectedX: 0, expectedZ: 1 },
        { angle: Math.PI, expectedX: -1, expectedZ: 0 },
        { angle: -Math.PI / 2, expectedX: 0, expectedZ: -1 },
    ];

    for (const direction of directions) {
        const yaw = planarAngleToYaw(direction.angle);

        assert.ok(Math.abs(Math.cos(yaw) - direction.expectedX) < 1e-10);
        assert.ok(Math.abs(-Math.sin(yaw) - direction.expectedZ) < 1e-10);
    }
});

test('typed planar bindings map XY, interpolate height and heading, and apply scale', () => {
    const parent = new Container3D();
    const world = createWorld();
    const Position2D = component(() => {
        return { x: 0, y: 0 };
    });
    const PreviousPosition2D = component(() => {
        return { x: 0, y: 0 };
    });
    const Height = component(() => {
        return { height: 0 };
    });
    const PreviousHeight = component(() => {
        return { height: 0 };
    });
    const Heading = component(() => {
        return { angle: 0 };
    });
    const PreviousHeading = component(() => {
        return { angle: 0 };
    });
    const Scale = component(() => {
        return { x: 1, y: 1, z: 1 };
    });

    world.types.component(Position2D)
        .component(PreviousPosition2D)
        .component(Height)
        .component(PreviousHeight)
        .component(Heading)
        .component(PreviousHeading)
        .component(Scale);
    world.features.add(
        createPixi3DFeature({
            parent,
            position: Position2D,
            plane: 'xz',
            height: Height,
            previousPosition: PreviousPosition2D,
            previousHeight: PreviousHeight,
            rotation: Heading,
            previousRotation: PreviousHeading,
            scale: Scale,
        }),
    );
    world.initialize();

    const root = new Container3D();
    const entity = world.newEntity()
        .set(Position2D, { x: 4, y: 6 })
        .set(PreviousPosition2D, { x: 0, y: 2 })
        .set(Height, { height: 4 })
        .set(PreviousHeight, { height: 2 })
        .set(Heading, { angle: Math.PI / 2 })
        .set(PreviousHeading, { angle: 0 })
        .set(Scale, { x: 2, y: 3, z: 4 })
        .set(Pixi3DVisual, {
            create: () => {
                return root;
            },
        })
        .setTag(Pixi3DDynamic);

    world.render(0.5);

    assert.equal(root.position.x, 2);
    assert.equal(root.position.y, 3);
    assert.equal(root.position.z, 4);
    assert.ok(Math.abs(root.rotation.y + Math.PI / 4) < 1e-8);
    assert.equal(root.scale.x, 2);
    assert.equal(root.scale.y, 3);
    assert.equal(root.scale.z, 4);
    entity.destroy();
    world.dispose();
    parent.destroy();
});

test('typed quaternion bindings set a direct 3D root quaternion', () => {
    const parent = new Container3D();
    const world = createWorld();
    const Position3D = component(() => {
        return { x: 0, y: 0, z: 0 };
    });
    const Rotation3D = component(() => {
        return { x: 0, y: 0, z: 0, w: 1 };
    });

    world.features.add(
        createPixi3DFeature({ parent, position: Position3D, rotation: Rotation3D }),
    );
    world.initialize();

    const root = new Container3D();

    world.newEntity()
        .set(Position3D, { x: 1, y: 2, z: 3 })
        .set(Rotation3D, { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 })
        .set(Pixi3DVisual, {
            create: () => {
                return root;
            },
        });
    world.render(1);

    assert.equal(root.position.x, 1);
    assert.equal(root.position.y, 2);
    assert.equal(root.position.z, 3);
    assert.ok(Math.abs(root.quaternion.y - Math.SQRT1_2) < 1e-8);
    assert.ok(Math.abs(root.quaternion.w - Math.SQRT1_2) < 1e-8);
    world.dispose();
    parent.destroy();
});

test('interpolates dynamic roots every frame and static roots only after a dirty marker', () => {
    let mapCalls = 0;
    const { parent, world } = setup({
        mapPose(pose) {
            mapCalls++;

            return mapLogicalXYToWorldXZ(pose);
        },
    });
    const staticRoot = new Container3D();
    const staticEntity = addRoot(
        world,
        staticRoot,
        { x: 8, y: 4, height: 2, yaw: 0 },
        { x: 4, y: 2, height: 0, yaw: 0 },
    );

    world.render(0);
    assert.equal(staticRoot.position.x, 6);
    assert.equal(staticRoot.position.y, 1);
    assert.equal(staticRoot.position.z, 3);
    assert.equal(mapCalls, 1);
    world.render(0);
    assert.equal(mapCalls, 1);

    staticEntity.ref(CurrentPose).x = 20;
    world.render(0);
    assert.equal(staticRoot.position.x, 6);
    markPixi3DDirty(staticEntity);
    world.render(0);
    assert.equal(staticRoot.position.x, 12);
    assert.equal(mapCalls, 2);

    const dynamicRoot = new Container3D();
    const dynamicEntity = addRoot(world, dynamicRoot, { x: 6, y: 0, height: 0, yaw: 0 });

    dynamicEntity.setTag(Pixi3DDynamic);
    world.render(0);
    dynamicEntity.ref(CurrentPose).x = 10;
    world.render(0);
    assert.equal(dynamicRoot.position.x, 8);
    assert.equal(mapCalls, 4);

    setPixi3DVisible(dynamicEntity, false);
    world.render(0);
    assert.equal(dynamicRoot.visible, false);

    world.dispose();
    parent.destroy();
});

test('a second owner cannot reuse an already-attached root or destroy its first view', () => {
    const { parent, world } = setup();
    const shared = new Container3D();
    const first = addRoot(world, shared, { x: 1, y: 2 });
    const second = addRoot(world, shared, { x: 3, y: 4 });

    assert.throws(() => {
        return world.render(0);
    }, /unattached root/);
    assert.equal(first.has(Pixi3DView), true);
    assert.equal(second.has(Pixi3DView), false);
    assert.equal(shared.destroyed, false);
    assert.equal(parent.children[0], shared);

    first.destroy();
    assert.equal(shared.destroyed, true);
    world.dispose();
    parent.destroy();
});

test('cloning logical pose and visual data creates an independent root on render', () => {
    const { parent, world } = setup();
    const originalRoot = new Container3D();
    const original = world.newEntity()
        .set(CurrentPose, poseRecord({ x: 2, y: 4 }))
        .set(PreviousPose, poseRecord({ x: 2, y: 4 }))
        .set(Pixi3DVisual, {
            create: () => {
                return originalRoot.parent ? new Container3D() : originalRoot;
            },
        });

    world.render(0);
    const clone = original.clone();

    assert.equal(clone.read(Pixi3DView).root, undefined);
    assert.equal(originalRoot.destroyed, false);

    world.render(0);
    const cloneRoot = clone.read(Pixi3DView).root;

    assert.ok(cloneRoot);
    assert.notEqual(cloneRoot, originalRoot);
    assert.equal(parent.children.length, 2);

    clone.destroy();
    assert.equal(cloneRoot.destroyed, true);
    assert.equal(originalRoot.destroyed, false);
    original.destroy();
    assert.equal(originalRoot.destroyed, true);
    world.dispose();
    parent.destroy();
});

test('direct-root picking emits exact entity GIDs and removes clone listeners independently', () => {
    const received = [];
    const roots = [];
    const { parent, world } = setup({}, (configuredWorld) => {
        configuredWorld.systems.addEventReceiver(Pixi3DSelectionRequest, (request) => {
            received.push(request.target);
        });
    });
    const original = world.newEntity()
        .set(CurrentPose, poseRecord({ x: 0, y: 0 }))
        .set(PreviousPose, poseRecord({ x: 0, y: 0 }))
        .set(Pixi3DVisual, {
            create: () => {
                const root = new Mesh3D();

                roots.push(root);

                return root;
            },
        });

    world.render(0);
    const clone = original.clone();

    world.render(0);
    assert.equal(roots.length, 2);
    assert.equal(roots[0]?.eventMode, 'static');
    assert.equal(roots[0]?.listenerCount('pointerdown'), 1);
    assert.equal(roots[1]?.listenerCount('pointerdown'), 1);

    roots[0]?.emit('pointerdown', {});
    roots[1]?.emit('pointerdown', {});
    world.update(0);

    assert.equal(received.length, 2);
    assert.equal(received[0], original.gid);
    assert.equal(received[1], clone.gid);
    assert.notEqual(received[0], received[1]);

    clone.delete(Pixi3DView);
    assert.equal(roots[1]?.listenerCount('pointerdown'), 0);
    assert.equal(roots[0]?.listenerCount('pointerdown'), 1);
    roots[1]?.emit('pointerdown', {});
    roots[0]?.emit('pointerdown', {});
    world.update(0);

    assert.equal(received.length, 3);
    assert.equal(received[2], original.gid);
    assert.equal(roots[0]?.destroyed, false);
    assert.equal(roots[1]?.destroyed, true);
    original.destroy();
    world.dispose();
    parent.destroy();
});

test('tap selection suppresses drags and clears only an explicit 3D background target', () => {
    const parent = new Container3D();
    const originalEventMode = parent.eventMode;
    const world = createWorld();
    const received = [];
    const cleared = [];

    world.types.component(CurrentPose)
        .component(PreviousPose);
    world.features.add(
        createPixi3DFeature({
            parent,
            readPose: (entity) => {
                return readPose(entity);
            },
            readPreviousPose: (entity) => {
                return readPose(entity, PreviousPose);
            },
            getAlpha: () => {
                return 1;
            },
            mapPose: mapLogicalXYToWorldXZ,
            selection: {
                gesture: { mode: 'tap', movementThresholdPx: 5 },
                backgroundTarget: parent,
            },
        }),
    );
    world.systems.addEventReceiver(Pixi3DSelectionRequest, (request) => {
        received.push(request.target);
    });
    world.systems.addEventReceiver(Pixi3DSelectionClearRequest, () => {
        cleared.push(true);
    });
    world.initialize();
    const root = new Mesh3D();
    const entity = addRoot(world, root, { x: 0, y: 0 });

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
    parent.emit('pointerdown', { pointerId: 5, global: { x: 2, y: 2 }, target3D: root });
    parent.emit('pointerup', { pointerId: 5, global: { x: 2, y: 2 }, target3D: root });
    parent.emit('pointerdown', {
        pointerId: 6,
        global: { x: 2, y: 2 },
        target3D: parent,
    });
    parent.emit('pointerup', { pointerId: 6, global: { x: 2, y: 2 }, target3D: parent });
    world.update(0);

    assert.deepEqual(received, [entity.gid]);
    assert.deepEqual(cleared, [true]);
    assert.equal(parent.eventMode, originalEventMode);
    assert.equal(parent.listenerCount('pointerdown'), 1);
    world.dispose();
    assert.equal(parent.listenerCount('pointerdown'), 0);
    assert.equal(root.listenerCount('pointerdown'), 0);
    assert.equal(entity.isAlive, false);
    parent.destroy();
});

test('picking can be disabled for direct roots', () => {
    const { parent, world } = setup({ picking: false });
    const root = new Mesh3D();
    const entity = addRoot(world, root, { x: 0, y: 0 });

    world.render(0);

    assert.notEqual(root.eventMode, 'static');
    assert.equal(root.listenerCount('pointerdown'), 0);
    entity.destroy();
    world.dispose();
    parent.destroy();
});

test('a failing custom destroy still falls back to safe instance cleanup', () => {
    const { parent, world } = setup();
    const geometry = new CubeGeometry();
    const material = new FlatMaterial();
    const mesh = new Mesh3D({ geometry, material });
    const entity = world.newEntity()
        .set(CurrentPose, poseRecord({ x: 0, y: 0 }))
        .set(Pixi3DVisual, {
            create: () => {
                return mesh;
            },
            destroy: () => {
                throw new Error('custom cleanup failed');
            },
        });

    world.render(0);

    const hasCustomCleanupError = (error) => {
        if (error instanceof AggregateError) {
            return error.errors.some(hasCustomCleanupError);
        }

        return error instanceof Error && error.message === 'custom cleanup failed';
    };

    assert.throws(() => {
        entity.destroy();
    }, hasCustomCleanupError);
    assert.equal(mesh.destroyed, true);
    assert.equal(material.destroyed, false);
    assert.equal(parent.children.length, 0);

    world.dispose();
    parent.destroy();
    geometry.destroy();
    material.destroy();
});

test('batch slot leases are exclusive and stale generations cannot hide a reused slot', () => {
    const batch = new BatchedMesh3D({ size: 1 });
    const pool = createPixi3DBatchSlotPool(batch);
    const first = pool.allocate();

    assert.ok(first);
    assert.equal(first.index, 0);
    assert.equal(first.setVisible(true), true);
    assert.equal(batch.getVisibleAt(0), true);
    assert.throws(() => {
        return createPixi3DBatchSlotPool(batch);
    }, /already owns/);
    assert.equal(first.release(), true);
    assert.equal(first.release(), false);
    assert.equal(batch.getVisibleAt(0), false);

    const second = pool.allocate();

    assert.ok(second);
    assert.equal(second.index, first.index);
    assert.notEqual(second.generation, first.generation);
    assert.equal(second.setVisible(true), true);
    assert.equal(first.setVisible(false), false);
    assert.equal(first.release(), false);
    assert.equal(batch.getVisibleAt(0), true);
    assert.equal(second.isCurrent(), true);

    pool.dispose();
    assert.equal(second.isCurrent(), false);
    assert.equal(batch.getVisibleAt(0), false);
    batch.destroy();
});

test('batch-slot component deletion releases its lease and batch sync writes world XZ matrices', () => {
    const parent = new Container3D();
    const batch = new BatchedMesh3D({ size: 1 });

    parent.addChild(batch);
    const pool = createPixi3DBatchSlotPool(batch);
    const world = createWorld();
    let matrixWrites = 0;
    let writtenMatrix;
    const originalSetMatrixAt = batch.setMatrixAt.bind(batch);

    batch.setMatrixAt = (index, matrix) => {
        matrixWrites++;
        writtenMatrix = Array.from(matrix.elements);
        originalSetMatrixAt(index, matrix);
    };

    world.types.component(CurrentPose)
        .component(PreviousPose);
    world.features.add(
        createPixi3DFeature({
            parent,
            readPose(entity) {
                return readPose(entity);
            },
            readPreviousPose(entity) {
                return readPose(entity, PreviousPose);
            },
            getAlpha: () => {
                return 1;
            },
            mapPose: mapLogicalXYToWorldXZ,
        }),
    );
    world.initialize();

    const lease = pool.allocate();

    assert.ok(lease);
    const pose = {
        x: 3,
        y: 7,
        height: 2,
        yaw: 0.4,
        pitch: 0.3,
        roll: -0.2,
        scale: { x: 1.5, y: 0.8, z: 2 },
    };
    const entity = world.newEntity()
        .set(CurrentPose, poseRecord(pose))
        .set(PreviousPose, poseRecord(pose));

    setPixi3DBatchSlot(entity, lease);
    const directRoot = new Container3D();
    const directEntity = world.newEntity()
        .set(CurrentPose, poseRecord(pose))
        .set(PreviousPose, poseRecord(pose));

    directEntity.set(Pixi3DVisual, {
        create: () => {
            return directRoot;
        },
    });
    world.render(0);
    directRoot.updateLocalTransform();

    assert.equal(batch.getVisibleAt(lease.index), true);
    assert.equal(matrixWrites, 1);
    assert.equal(batch.matrices.data[batch.matrices.offset + 12], 3);
    assert.equal(batch.matrices.data[batch.matrices.offset + 13], 2);
    assert.equal(batch.matrices.data[batch.matrices.offset + 14], 7);

    assert.ok(writtenMatrix);

    for (let index = 0; index < 16; index++) {
        assert.ok(
            Math.abs(
                (writtenMatrix[index] ?? 0) -
                    (directRoot.localTransform.elements[index] ?? 0),
            ) < 1e-5,
            `direct and batch transforms agree at matrix lane ${index}`,
        );
    }

    entity.destroy();
    assert.equal(lease.isCurrent(entity.gid), false);
    assert.equal(batch.getVisibleAt(lease.index), false);
    world.dispose();
    pool.dispose();
    parent.destroy();
});

test('one batch-slot lease cannot be assigned to two exact entity identities', () => {
    const batch = new BatchedMesh3D({ size: 1 });
    const pool = createPixi3DBatchSlotPool(batch);
    const lease = pool.allocate();
    const world = createWorld();

    assert.ok(lease);
    world.types.component(CurrentPose);
    world.features.add(
        createPixi3DFeature({
            parent: new Container3D(),
            readPose: (entity) => {
                return readPose(entity);
            },
            getAlpha: () => {
                return 1;
            },
            mapPose: mapLogicalXYToWorldXZ,
        }),
    );
    world.initialize();
    const first = world.newEntity()
        .set(CurrentPose, poseRecord({ x: 0, y: 0 }));
    const second = world.newEntity()
        .set(CurrentPose, poseRecord({ x: 1, y: 1 }));

    setPixi3DBatchSlot(first, lease);
    assert.throws(() => {
        return setPixi3DBatchSlot(second, lease);
    }, /already owned or stale/);
    assert.equal(lease.isCurrent(first.gid), true);
    assert.equal(lease.isCurrent(second.gid), false);
    const copiedSlot = first.clone(Pixi3DBatchSlot);

    assert.equal(copiedSlot.read(Pixi3DBatchSlot).lease, undefined);
    assert.equal(lease.isCurrent(first.gid), true);
    copiedSlot.destroy();

    first.destroy();
    const replacement = pool.allocate();

    assert.ok(replacement);
    assert.equal(replacement.index, lease.index);
    assert.notEqual(replacement.generation, lease.generation);
    world.dispose();
    pool.dispose();
    batch.destroy();
});

test('a stale entity lease cannot hide or release a slot after exact-generation reuse', () => {
    const parent = new Container3D();
    const batch = new BatchedMesh3D({ size: 1 });

    parent.addChild(batch);
    const pool = createPixi3DBatchSlotPool(batch);
    const world = createWorld();

    world.types.component(CurrentPose);
    world.features.add(
        createPixi3DFeature({
            parent,
            readPose: (entity) => {
                return readPose(entity);
            },
            getAlpha: () => {
                return 1;
            },
            mapPose: mapLogicalXYToWorldXZ,
        }),
    );
    world.initialize();
    const oldLease = pool.allocate();

    assert.ok(oldLease);
    const oldOwner = world.newEntity()
        .set(CurrentPose, poseRecord({ x: 0, y: 0 }));

    setPixi3DBatchSlot(oldOwner, oldLease);
    assert.equal(oldLease.release(oldOwner.gid), true);

    const currentLease = pool.allocate();

    assert.ok(currentLease);
    const currentOwner = world.newEntity()
        .set(CurrentPose, poseRecord({ x: 7, y: 5 }));

    setPixi3DBatchSlot(currentOwner, currentLease);
    world.render(0);
    assert.equal(batch.getVisibleAt(currentLease.index), true);

    oldOwner.destroy();
    assert.equal(currentLease.isCurrent(currentOwner.gid), true);
    assert.equal(batch.getVisibleAt(currentLease.index), true);

    world.dispose();
    pool.dispose();
    parent.destroy();
});

test('a stale entity reference cannot hide or release a slot after exact-generation reuse', () => {
    const batch = new BatchedMesh3D({ size: 1 });
    const pool = createPixi3DBatchSlotPool(batch);
    const parent = new Container3D();

    parent.addChild(batch);
    const world = createWorld();

    world.types.component(CurrentPose);
    world.features.add(
        createPixi3DFeature({
            parent,
            readPose: (entity) => {
                return readPose(entity);
            },
            getAlpha: () => {
                return 1;
            },
            mapPose: mapLogicalXYToWorldXZ,
        }),
    );
    world.initialize();
    const stale = pool.allocate();

    assert.ok(stale);
    const oldOwner = world.newEntity()
        .set(CurrentPose, poseRecord({ x: 1, y: 2 }));

    setPixi3DBatchSlot(oldOwner, stale);
    assert.equal(stale.release(oldOwner.gid), true);

    const current = pool.allocate();

    assert.ok(current);
    const currentOwner = world.newEntity()
        .set(CurrentPose, poseRecord({ x: 7, y: 5 }));

    setPixi3DBatchSlot(currentOwner, current);
    world.render(0);

    assert.equal(current.isCurrent(currentOwner.gid), true);
    assert.equal(batch.getVisibleAt(current.index), true);

    oldOwner.destroy();
    assert.equal(current.isCurrent(currentOwner.gid), true);
    assert.equal(batch.getVisibleAt(current.index), true);

    currentOwner.destroy();
    assert.equal(batch.getVisibleAt(current.index), false);
    world.dispose();
    pool.dispose();
    parent.destroy();
    batch.destroy();
});
