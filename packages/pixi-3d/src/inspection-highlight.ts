import {
    BatchedMesh3D,
    Container3D,
    FlatMaterial,
    Material3D,
    PhongMaterial,
    Matrix4,
    Mesh3D,
    Quaternion,
    Vector3,
} from '@pixi/3d';
import type { Geometry3D } from '@pixi/3d';
import type {
    Pixi3DInspectionHighlight,
    Pixi3DInspectionTarget,
} from './render-context.js';

interface Source {
    readonly identity: object;
    readonly geometry: Geometry3D;
    readonly world: Matrix4;
}

/** Creates an inspection-only inverted-hull outline using shared source geometry. */
export function createInspectionHighlight(
    parent: Container3D,
): Pixi3DInspectionHighlight {
    const root = new Container3D({ label: 'DevTools outline', eventMode: 'none' });
    const layers = [
        { scale: 1.025, alpha: 0.95 },
        { scale: 1.065, alpha: 0.24 },
        { scale: 1.12, alpha: 0.08 },
    ];
    const materials = layers.map(({ alpha }) => {
        const material = new FlatMaterial({
            baseColor: 0x42d8ff,
            alpha,
            alphaMode: 'blend',
        });

        material.state.cullMode = 'front';
        material.state.depthTest = true;
        material.state.depthMask = false;

        return material;
    });
    let disposed = false;
    let sources: Source[] = [];
    let shells: Mesh3D[][] = [];

    function clear(): void {
        if (!root.destroyed) {
            root.removeFromParent();

            for (const mesh of root.removeChildren()) {
                mesh.destroy({ children: true });
            }
        }

        sources = [];
        shells = [];
    }

    function collect(target: Pixi3DInspectionTarget): Source[] | null {
        if (target.kind === 'slot') {
            const snapshot = target.lease.readSnapshot();
            const slot = target.lease.batch.items[target.lease.index];

            if (
                !snapshot?.visible ||
                !snapshot.geometry ||
                !slot ||
                slot.billboardMode !== 'none' ||
                snapshot.geometry.morphTargetCount
            ) {
                return null;
            }

            return [
                {
                    identity: target.lease,
                    geometry: snapshot.geometry,
                    world: target.lease.batch
                        .getGlobalTransform()
                        .append(snapshot.matrix),
                },
            ];
        }

        const result: Source[] = [];
        const stack = [target.node];
        const seen = new Set<Container3D>();

        while (stack.length) {
            const node = stack.pop()!;

            if (node === root || seen.has(node) || node.destroyed || !node.visible) {
                continue;
            }

            seen.add(node);

            if (seen.size > 4096 || node instanceof BatchedMesh3D) {
                return null;
            }

            if (node instanceof Mesh3D) {
                const material = node.material;
                const standard = [FlatMaterial, Material3D, PhongMaterial].some(
                    (type) => {
                        return material.constructor === type;
                    },
                );

                if (
                    !standard ||
                    material.alphaMode !== 'opaque' ||
                    !material.state.depthTest ||
                    !material.state.depthMask ||
                    node.skeleton ||
                    node.weights ||
                    node.geometry.morphTargetCount ||
                    node.billboardMode !== 'none'
                ) {
                    return null;
                }

                if (result.length >= 128) {
                    return null;
                }

                result.push({
                    identity: node,
                    geometry: node.geometry,
                    world: node.getGlobalTransform(),
                });
            }

            stack.push(...node.children);
        }

        return result.length ? result : null;
    }

    const position = new Vector3();
    const scale = new Vector3();
    const rotation = new Quaternion();
    const inverse = new Matrix4();
    const local = new Matrix4();
    const rebuilt = new Matrix4();
    const offset = new Matrix4();
    const expansion = new Matrix4();

    function place(mesh: Mesh3D, source: Source, factor: number): boolean {
        const bounds = source.geometry.bounds3D;
        const extent = [
            bounds.max.x - bounds.min.x,
            bounds.max.y - bounds.min.y,
            bounds.max.z - bounds.min.z,
        ];

        if (
            !extent.every((value) => {
                return Number.isFinite(value) && value > 1e-8;
            })
        ) {
            return false;
        }

        const center = {
            x: (bounds.min.x + bounds.max.x) / 2,
            y: (bounds.min.y + bounds.max.y) / 2,
            z: (bounds.min.z + bounds.max.z) / 2,
        };

        if (![center.x, center.y, center.z].every(Number.isFinite)) {
            return false;
        }

        local.copyFrom(inverse)
            .append(source.world)
            .append(offset.makeTranslation(center.x, center.y, center.z))
            .append(expansion.makeScale(factor, factor, factor))
            .append(offset.makeTranslation(-center.x, -center.y, -center.z));

        if (
            !Array.from(local.elements)
                .every(Number.isFinite) ||
            Math.abs(local.determinant()) < 1e-10
        ) {
            return false;
        }

        local.decompose(position, rotation, scale);
        rebuilt.compose(position, rotation, scale);

        // A TRS scene node cannot represent shear exactly.
        if (
            local.elements.some((value, i) => {
                return (
                    Math.abs(value - rebuilt.elements[i]!) >
                    1e-4 * Math.max(1, Math.abs(value))
                );
            })
        ) {
            return false;
        }

        mesh.position.set(position.x, position.y, position.z);
        mesh.quaternion = rotation;
        mesh.scale.set(scale.x, scale.y, scale.z);

        return true;
    }

    return {
        update(target) {
            if (disposed || parent.destroyed) {
                return false;
            }

            try {
                const next = collect(target);

                if (!next) {
                    clear();

                    return false;
                }

                inverse.getInverse(parent.getGlobalTransform(), true);

                if (
                    next.length !== sources.length ||
                    next.some((s, i) => {
                        return (
                            s.identity !== sources[i]?.identity ||
                            s.geometry !== sources[i]?.geometry
                        );
                    })
                ) {
                    clear();
                    sources = next;
                    shells = next.map((source) => {
                        return layers.map((_, i) => {
                            const mesh = new Mesh3D({
                                geometry: source.geometry,
                                material: materials[i]!,
                                castShadow: false,
                                receiveShadow: false,
                                layers: 0,
                                eventMode: 'none',
                                renderOrder: i + 1,
                            });

                            root.addChild(mesh);

                            return mesh;
                        });
                    });
                }

                for (let i = 0; i < next.length; i++) {
                    for (let j = 0; j < layers.length; j++) {
                        if (!place(shells[i]![j]!, next[i]!, layers[j]!.scale)) {
                            clear();

                            return false;
                        }
                    }
                }

                if (root.parent !== parent) {
                    parent.addChild(root);
                }

                sources = next;

                return true;
            } catch {
                clear();

                return false;
            }
        },
        clear,
        dispose() {
            if (disposed) {
                return;
            }

            disposed = true;
            clear();

            if (!root.destroyed) {
                root.destroy({ children: true });
            }

            for (const material of materials) {
                material.destroy();
            }
        },
        owns: (node) => {
            return node === root;
        },
    };
}
