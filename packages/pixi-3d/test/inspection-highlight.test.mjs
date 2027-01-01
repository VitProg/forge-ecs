import test from 'node:test';
import assert from 'node:assert/strict';
import {
    BatchedMesh3D,
    Container3D,
    CubeGeometry,
    FlatMaterial,
    Matrix4,
    Mesh3D,
} from '@pixi/3d';
import {
    createPixi3DInspectionHighlight,
    createPixi3DBatchSlotPool,
} from '../dist/src/index.js';

test('outline uses shared geometry, depth-tested private materials and releases only its own nodes', async () => {
    const parent = new Container3D();
    const geometry = new CubeGeometry();
    const material = new FlatMaterial({ baseColor: 0xabcdef });
    const mesh = new Mesh3D({ geometry, material });

    parent.addChild(mesh);
    mesh.position.set(2, 3, 4);
    const highlight = await createPixi3DInspectionHighlight(parent);

    assert.equal(parent.children.length, 1);
    assert.equal(highlight.update({ kind: 'node', node: mesh }), true);
    const root = parent.children.find((n) => {
        return highlight.owns(n);
    });

    assert.ok(root);
    assert.equal(root.children.length, 3);

    for (const shell of root.children) {
        assert.equal(shell.geometry, geometry);
        assert.notEqual(shell.material, material);
        assert.equal(shell.material.state.depthTest, true);
        assert.equal(shell.material.state.depthMask, false);
        assert.equal(shell.material.state.cullMode, 'front');
        assert.equal(shell.layers, 0);
    }

    const shells = [...root.children];

    mesh.position.x = 8;
    assert.equal(highlight.update({ kind: 'node', node: mesh }), true);
    assert.equal(root.children[0], shells[0]);
    assert.ok(Math.abs(shells[0].getGlobalTransform().elements[12] - 8) < 1e-5);
    highlight.clear();
    assert.deepEqual(parent.children, [mesh]);
    assert.ok(geometry.positions.length > 0);
    assert.equal(material.destroyed, false);
    highlight.dispose();
    highlight.dispose();
    assert.equal(highlight.update({ kind: 'node', node: mesh }), false);
    mesh.destroy();
    parent.destroy();
    geometry.destroy();
    material.destroy();
});

test('one slot uses its current matrix and stale leases fall back', async () => {
    const parent = new Container3D();
    const batch = new BatchedMesh3D({ size: 2 });

    parent.addChild(batch);
    const pool = createPixi3DBatchSlotPool(batch);
    const lease = pool.allocate();
    const other = pool.allocate();
    const geometry = new CubeGeometry();

    assert.ok(lease && other);
    lease.setGeometry(geometry);
    lease.setVisible(true);
    other.setVisible(true);
    lease.setMatrix(
        new Matrix4()
            .makeTranslation(3, 4, 5),
    );
    const highlight = await createPixi3DInspectionHighlight(parent);

    assert.equal(highlight.update({ kind: 'slot', lease }), true);
    const root = parent.children.find((n) => {
        return highlight.owns(n);
    });

    assert.equal(root.children.length, 3);
    assert.equal(root.children[0].geometry, geometry);
    assert.equal(root.children[0].getGlobalTransform().elements[12], 3);
    lease.setMatrix(
        new Matrix4()
            .makeTranslation(7, 4, 5),
    );
    assert.equal(highlight.update({ kind: 'slot', lease }), true);
    assert.equal(root.children[0].getGlobalTransform().elements[12], 7);
    lease.release();
    assert.equal(highlight.update({ kind: 'slot', lease }), false);
    assert.equal(parent.children.length, 1);
    highlight.dispose();
    pool.dispose();
    batch.destroy();
    parent.destroy();
    geometry.destroy();
});
test('flat geometry and transparent or custom materials use the fallback', async () => {
    const parent = new Container3D();
    const geometry = new CubeGeometry();
    const opaque = new FlatMaterial();
    const transparent = new FlatMaterial({ alphaMode: 'blend', alpha: 0.5 });
    const mesh = new Mesh3D({ geometry, material: transparent });

    parent.addChild(mesh);
    const highlight = await createPixi3DInspectionHighlight(parent);

    assert.equal(highlight.update({ kind: 'node', node: mesh }), false);
    assert.deepEqual(parent.children, [mesh]);
    mesh.material = opaque;
    assert.equal(highlight.update({ kind: 'node', node: mesh }), true);
    highlight.dispose();
    mesh.destroy();
    parent.destroy();
    geometry.destroy();
    opaque.destroy();
    transparent.destroy();
});
test('planar geometry and custom material do not claim an outline', async () => {
    const { PlaneGeometry } = await import('@pixi/3d');

    class CustomMaterial extends FlatMaterial {}
    const parent = new Container3D();
    const plane = new PlaneGeometry();
    const cube = new CubeGeometry();
    const standard = new FlatMaterial();
    const custom = new CustomMaterial();
    const mesh = new Mesh3D({ geometry: plane, material: standard });

    parent.addChild(mesh);
    const highlight = await createPixi3DInspectionHighlight(parent);

    assert.equal(highlight.update({ kind: 'node', node: mesh }), false);
    mesh.geometry = cube;
    mesh.material = custom;
    assert.equal(highlight.update({ kind: 'node', node: mesh }), false);
    highlight.dispose();
    mesh.destroy();
    parent.destroy();
    plane.destroy();
    cube.destroy();
    standard.destroy();
    custom.destroy();
});
