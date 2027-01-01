import type { EntityGID } from '../descriptors.js';

/** Owns reverse relation indexes keyed by relation descriptor and target entity ID. */
export class RelationIndex {
    private readonly byRelation = new Map<symbol, Map<number, Set<number>>>();

    add(relation: symbol, source: number, targets: readonly EntityGID[]): void {
        let index = this.byRelation.get(relation);

        if (!index) {
            index = new Map();
            this.byRelation.set(relation, index);
        }

        for (const target of targets) {
            let sources = index.get(target.id);

            if (!sources) {
                sources = new Set();
                index.set(target.id, sources);
            }

            sources.add(source);
        }
    }

    remove(relation: symbol, source: number, targets: readonly EntityGID[]): void {
        const index = this.byRelation.get(relation);

        if (!index) {
            return;
        }

        for (const target of targets) {
            const sources = index.get(target.id);

            sources?.delete(source);

            if (sources?.size === 0) {
                index.delete(target.id);
            }
        }

        if (!index.size) {
            this.byRelation.delete(relation);
        }
    }

    sources(relation: symbol, targetId: number): ReadonlySet<number> | undefined {
        const targets = this.byRelation.get(relation);

        return targets?.get(targetId);
    }

    clear(): void {
        this.byRelation.clear();
    }
}
