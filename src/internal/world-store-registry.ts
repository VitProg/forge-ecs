import type { EntityTypeDef } from '../query-filters.js';
import type { Store } from '../world-internal.js';

/** Owns descriptor-to-storage indexes used by a World instance. */
export class WorldStoreRegistry {
    private readonly byKey = new Map<symbol, Store>();

    private readonly byStableId = new Map<string, Store>();

    private readonly byRuntimeId: (Store | undefined)[] = [];

    get size(): number {
        return this.byKey.size;
    }

    has(key: symbol): boolean {
        return this.byKey.has(key);
    }

    values(): IterableIterator<Store> {
        return this.byKey.values();
    }

    register(store: Store): void {
        const stableId = store.def.stableId;

        if (stableId !== undefined) {
            if (!stableId || this.byStableId.has(stableId)) {
                throw new Error('Duplicate/empty stable descriptor ID');
            }

            this.byStableId.set(stableId, store);
        }

        this.byKey.set(store.def.key, store);

        const runtimeId = store.def.runtimeId;

        if (runtimeId !== undefined && this.byRuntimeId[runtimeId] === undefined) {
            this.byRuntimeId[runtimeId] = store;
        }
    }

    get(def: EntityTypeDef): Store {
        const fast =
            def.runtimeId === undefined ? undefined : this.byRuntimeId[def.runtimeId];

        if (fast?.def === def) {
            return fast;
        }

        const store = this.byKey.get(def.key);

        if (!store || store.def !== def) {
            throw new Error('Type not registered');
        }

        return store;
    }

    getByStableId(stableId: string): Store | undefined {
        return this.byStableId.get(stableId);
    }

    clear(): void {
        this.byRuntimeId.length = 0;
        this.byKey.clear();
        this.byStableId.clear();
    }
}
