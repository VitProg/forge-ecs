import type {
    ComponentData,
    ComponentToken,
    EntityPredicate,
    EntityRef,
    EntityTypeDef,
} from './query-filters.js';
import type { TagDef } from './descriptors.js';
import type { Entity } from './entity.js';
import type { QueryBinding } from './world-internal.js';
import type { EntityIds, QueryEntityIds } from './world-types.js';
import type { World } from './world.js';
import type {
    AllNumeric,
    ColumnValues,
    ComponentValues,
    SelectedComponents,
} from './query-types.js';

/** Snapshot candidates are stored in a reusable buffer for their nesting depth. */
export class Query<T extends readonly EntityTypeDef[] = readonly EntityTypeDef[]> {
    constructor(
        private readonly world: World,
        private readonly binding: QueryBinding,
        private readonly predicate?: EntityPredicate,
    ) {
        // No additional action is required.
    }

    forEach(callback: (entity: Entity) => void): void {
        this.world.runQuery(this.binding, callback, false, false, this.predicate);
    }

    /** Direct typed data with the previous snapshot semantics for structural changes. */
    forEachComponents(callback: (...values: ComponentValues<T>) => void): void {
        this.world.runQuery(
            this.binding,
            callback as (...values: unknown[]) => void,
            true,
            false,
            this.predicate,
        );
    }

    /** Entity and required components from one lifetime; ordinary snapshot with live recheck. */
    forEachEntityComponents(
        callback: (entity: Entity, ...values: ComponentValues<T>) => void,
    ): void {
        this.world.runEntityComponents(
            this.binding,
            callback as (entity: Entity, ...values: unknown[]) => void,
            false,
            this.predicate,
        );
    }

    /** Entity together with components under the world's shared structural guard. */
    forEachStableEntityComponents(
        callback: (entity: Entity, ...values: ComponentValues<T>) => void,
    ): void {
        this.world.runEntityComponents(
            this.binding,
            callback as (entity: Entity, ...values: unknown[]) => void,
            true,
            this.predicate,
        );
    }

    /** Lazy snapshot on the first next; each candidate is checked before yield. */
    iterate(): IterableIterator<Entity, undefined, unknown> {
        return this.world.iterateQuery(this.binding, this.predicate);
    }

    /** Independent iterable for for...of; breaking the pass does not leave a guard behind. */
    [Symbol.iterator](): IterableIterator<Entity, undefined, unknown> {
        return this.iterate();
    }

    /** Separate tuple per record: entity and required components, without repeated Ref/Read calls. */
    *iterateComponents(): IterableIterator<
        readonly [Entity, ...ComponentValues<T>],
        undefined,
        unknown
    > {
        for (const entity of this.iterate()) {
            const values = this.binding.components.map((store) => {
                return store.values.get(entity.id);
            });

            yield [entity, ...values] as unknown as readonly [
                Entity,
                ...ComponentValues<T>,
            ];
        }
    }

    /** Stable entity composition: field updates are allowed, structural calls are rejected. */
    forEachStable(callback: (entity: Entity) => void): void {
        this.world.runQuery(this.binding, callback, false, true, this.predicate);
    }

    forEachStableComponents(callback: (...values: ComponentValues<T>) => void): void {
        this.world.runQuery(
            this.binding,
            callback as (...values: unknown[]) => void,
            true,
            true,
            this.predicate,
        );
    }

    /** Numeric columns and matching IDs in one callback; borrowed buffers are valid only during the pass. */
    forEachColumns(
        this: AllNumeric<T> extends true ? Query<T> : never,
        callback: <Scope>(
            ids: QueryEntityIds<Scope>,
            ...columns: ColumnValues<T, Scope>
        ) => void,
    ): void {
        this.world.runColumns(
            this.binding,
            callback as (ids: EntityIds, ...columns: unknown[]) => void,
            this.predicate,
        );
    }

    /** Live data predicate: checked on every pass and excluded from the membership cache. */
    where(predicate: EntityPredicate): Query<T> {
        if (typeof predicate !== 'function') {
            throw new TypeError('Where requires a predicate');
        }

        const previous = this.predicate;

        return new Query(
            this.world,
            this.binding,
            previous
                ? (entity) => {
                      return (
                          this.world.testPredicate(previous, entity) &&
                          this.world.testPredicate(predicate, entity)
                      );
                  }
                : predicate,
        );
    }

    count(): number {
        return this.world.selectQuery(
            this.binding,
            this.predicate,
            Infinity,
            true,
        ) as number;
    }

    entitiesCount(): number {
        return this.count();
    }

    any(): boolean {
        return this.first() !== undefined;
    }

    first(): Entity | undefined {
        return (
            this.world.selectQuery(this.binding, this.predicate, 1) as readonly Entity[]
        )[0];
    }

    one(): Entity | undefined {
        const values = this.world.selectQuery(
            this.binding,
            this.predicate,
            2,
        ) as readonly Entity[];

        return values.length === 1 ? values[0] : undefined;
    }

    contains(entity: EntityRef): boolean {
        return this.world.queryContains(this.binding, entity, this.predicate);
    }

    toArray(): readonly Entity[] {
        return this.world.selectQuery(this.binding, this.predicate) as readonly Entity[];
    }

    entities(): readonly Entity[] {
        return this.toArray();
    }

    /** Batch uses a snapshot of ordinary For; newly created entities are not added. */
    add(...defs: readonly ComponentToken[]): number {
        this.world.checkBatch(defs, 'component');

        return this.world.applyQuery(this.binding, this.predicate, (entity) => {
            return entity.addMany(...defs);
        });
    }

    set<D extends ComponentToken>(def: D, value: NoInfer<ComponentData<D>>): number {
        this.world.checkBatch([def], 'component');

        return this.world.applyQuery(this.binding, this.predicate, (entity) => {
            return entity.setMany([def, value]);
        });
    }

    delete(...defs: readonly EntityTypeDef[]): number {
        this.world.checkBatch(defs);

        return this.world.applyQuery(
            this.binding,
            this.predicate,
            (entity) => {
                return entity.deleteMany(...defs);
            },
            true,
        );
    }

    setTag(...defs: readonly TagDef[]): number {
        this.world.checkBatch(defs, 'tag');

        return this.world.applyQuery(this.binding, this.predicate, (entity) => {
            for (const def of defs) {
                entity.setTag(def);
            }
        });
    }

    destroy(): number {
        this.world.assertStructural();

        return this.world.destroyEntities(this.toArray());
    }

    clone(...types: readonly EntityTypeDef[]): readonly Entity[] {
        this.world.assertStructural();

        return this.world.cloneEntities(this.toArray(), ...types);
    }
}
