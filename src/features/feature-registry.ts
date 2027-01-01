import type { World } from '../world.js';
import type { ExactSystem } from '../systems/system-types.js';

/** Hooks register globally ordered world setup passes. */
export interface FeatureDefinition {
    readonly registerTypes?: (ecs: World) => void;

    readonly registerState?: (ecs: World) => void;

    readonly registerServices?: (ecs: World) => void;

    readonly registerSystems?: (ecs: World) => void;
}

const featureIdentity: unique symbol = Symbol('feature.identity');

/** Opaque feature descriptor with identity local to each World registry. */
export interface FeatureDef extends FeatureDefinition {
    readonly [featureIdentity]: true;
}

export function createFeature<S extends FeatureDefinition>(
    definition: ExactSystem<S, FeatureDefinition>,
): FeatureDef {
    const feature: FeatureDefinition = { ...definition };

    Object.defineProperty(feature, featureIdentity, {
        value: true,
        enumerable: false,
    });

    return Object.freeze(feature) as FeatureDef;
}

/** Runs all feature passes before system initialization. */
export class FeatureRegistry {
    private readonly features: FeatureDef[] = [];

    private readonly identities = new Set<FeatureDef>();

    private started = false;

    private disposed = false;

    constructor(private readonly world: World) {
        // No additional action is required.
    }

    add(feature: FeatureDef): this {
        if (this.disposed || this.started) {
            throw new Error('Features регистрируются до Initialize');
        }

        if (this.identities.has(feature)) {
            throw new Error('Feature descriptor is already registered');
        }

        this.identities.add(feature);
        this.features.push(feature);

        return this;
    }

    initialize(): void {
        if (this.disposed || this.started) {
            throw new Error('Features уже инициализировались или закрыты');
        }

        this.started = true;

        for (const feature of this.features) {
            feature.registerTypes?.(this.world);
        }

        for (const feature of this.features) {
            feature.registerState?.(this.world);
        }

        for (const feature of this.features) {
            feature.registerServices?.(this.world);
        }

        for (const feature of this.features) {
            feature.registerSystems?.(this.world);
        }

        this.world.systems.initialize();
    }

    dispose(): void {
        if (this.disposed) {
            return;
        }

        this.disposed = true;
        this.features.length = 0;
        this.identities.clear();
    }
}
