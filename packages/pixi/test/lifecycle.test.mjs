import assert from 'node:assert/strict';
import test from 'node:test';
import { Container, Sprite, Texture } from 'pixi.js';
import { component, createWorld } from '@forge-ecs/core';
import { createPixiFeature, PixiView, PixiVisual } from '../dist/src/index.js';

const Position = component(() => {
    return { x: 0, y: 0, angle: 0 };
});

function setup() {
    const stage = new Container();
    const world = createWorld();

    world.features.add(
        createPixiFeature({
            parent: stage,
            transform: Position,
            readTransform: (value) => {
                return { x: value.x, y: value.y, rotation: value.angle };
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

    world.features.add(
        createPixiFeature({
            parent,
            transform: Position,
            readTransform: (value) => {
                return value;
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
return world.render(0)
}, /model construction failed/);
    assert.equal(cleanup, 1);
    assert.equal(partial.destroyed, true);
    world.dispose();
});
