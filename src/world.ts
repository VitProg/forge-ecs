import type {
    CodecContext,
    ComponentDef,
    EntityGID,
    EventDef,
    MultiDef,
    RelationDef,
    ResourceDef,
    TagDef,
} from './descriptors.js';
import { EventBus } from './events.js';
import type { EventReceiver } from './events.js';
import { CoreState } from './state.js';
import { FeatureRegistry, SystemRegistry } from './features.js';
import type { FeatureDef } from './features.js';
import { MultiValue } from './multi.js';
import type { NumericRecord, NumericSchema } from './numeric.js';
import type {
    ComponentEntries,
    ComponentToken,
    EntityPredicate,
    EntityRef,
    EntityTypeDef,
    GraphSearchOptions,
    QueryFilter,
    TraverseOptions,
} from './query-filters.js';
import { Entity } from './entity.js';
import { Query } from './query.js';
import { WorldStoreRegistry } from './internal/world-store-registry.js';
import { RelationIndex } from './internal/relation-index.js';
import {
    linkRelation,
    relationNeighbors,
    relationSources,
    relationTargets,
    unlinkRelation,
} from './internal/relation-operations.js';
import { scanRelations as scanRelationPage } from './internal/relation-scan.js';
import { EntitySlots } from './internal/entity-slots.js';
import { ResourceRegistry } from './internal/resources.js';
import type { ResourceEntry } from './internal/resources.js';
import {
    createSimpleStore,
    createValueStore,
    installStoreValue,
    setStorePresence,
} from './internal/component-store.js';
import {
    findGraphPath,
    normalizeGraphOptions,
    traverseGraph,
} from './internal/graph-traversal.js';
import { buildQueryCache, matchesQueryBinding } from './internal/query-cache.js';
import { prepareQueryBinding } from './internal/query-binding.js';
import { compileQueryFilter } from './internal/query-filter-compiler.js';
import {
    runAddMany,
    runDeleteMany,
    runDestroyEntities,
    runNewEntities,
    runSetMany,
} from './internal/entity-batch.js';
import {
    runColumns as executeColumns,
    runEntityComponents as executeEntityComponents,
    runQuery as executeQuery,
} from './internal/query-execution.js';
import type { QueryExecutionHost } from './internal/query-execution.js';
import {
    applyQuery as applyQuerySelection,
    iterateQuery as iterateQuerySelection,
    queryContains as queryContainsSelection,
    selectQuery as selectQuerySelection,
} from './internal/query-selection.js';
import type { QuerySelectionHost } from './internal/query-selection.js';
import {
    cloneEntity as cloneEntityData,
    cloneEntityBatch,
    copyEntity as copyEntityData,
} from './internal/entity-copy.js';
import type { EntityCopyHost } from './internal/entity-copy.js';
import type {
    BoundFilter,
    QueryBinding,
    QueryCache,
    RelationScanPosition,
    Store,
} from './world-internal.js';
import type {
    EntityIds,
    EntityScanCursor,
    EntityScanOptions,
    EntityScanResult,
    QueryEntityIds,
    RelationScanCursor,
    RelationScanOptions,
    RelationScanResult,
    WorldCatalog,
} from './world-types.js';
import type { SelectedComponents } from './query-types.js';
import { serializeSnapshot } from './internal/snapshot/flat-codec.js';
import { createSnapshot } from './internal/snapshot/write.js';
import { integer, MAX_GENERATION, record } from './internal/snapshot/schema.js';
import { validateSnapshotHeader } from './internal/snapshot/validation.js';
import { prepareSnapshotLoad } from './internal/snapshot/prepare.js';
import {
    reconstructSnapshotEntityTable,
    restoreSnapshotPayload,
} from './internal/snapshot/restore.js';
export { Entity, Query };
export { flatCodec } from './internal/snapshot/flat-codec.js';
export * from './query-filters.js';
export * from './world-types.js';

/** Type registration is separate from entity creation and returns a fluent registry. */
export class TypeRegistry {
    private declaredEvents: Map<symbol, EventDef<any>> | undefined;

    private declaredResources: Map<symbol, ResourceDef<any>> | undefined;

    /** Возвращает явно объявленные определения событий и ресурсов. */
    getDefinitions(): {
        events: readonly EventDef<any>[];
        resources: readonly ResourceDef<any>[];
    } {
        return {
            events: [...(this.declaredEvents?.values() ?? [])],
            resources: [...(this.declaredResources?.values() ?? [])],
        };
    }

    /** Освобождает определения при уничтожении мира. */
    clear(): void {
        this.declaredEvents?.clear();
        this.declaredEvents = undefined;
        this.declaredResources?.clear();
        this.declaredResources = undefined;
    }

    constructor(private readonly world: World) {
        // No additional action is required.
    }

    component<T extends object>(def: ComponentDef<T>): this {
        this.world.registerValue(def);

        return this;
    }

    multi<T extends object>(def: MultiDef<T>): this {
        this.world.registerValue(def);

        return this;
    }

    tag(def: TagDef): this {
        this.world.registerSimple(def);

        return this;
    }

    relation(def: RelationDef): this {
        this.world.registerSimple(def);

        return this;
    }

    event<T>(def: EventDef<T>): this {
        this.world.assertOpen();
        (this.declaredEvents ??= new Map()).set(def.key, def);

        return this;
    }

    resource<T>(def: ResourceDef<T>): this {
        this.world.assertOpen();
        (this.declaredResources ??= new Map()).set(def.key, def);

        return this;
    }
}

/** Standalone world without Unity/React, with component Uint32 presence masks. */
export class World {
    readonly types = new TypeRegistry(this);

    readonly events = new EventBus();

    readonly state = new CoreState(this);

    readonly systems = new SystemRegistry(this);

    readonly features = new FeatureRegistry(this);

    private readonly identity = Symbol('World');

    private epoch = 0;

    private readonly entitySlots = new EntitySlots();

    private readonly storeRegistry = new WorldStoreRegistry();

    private readonly queryBindings = new Map<string, QueryBinding>();

    private readonly cachedBindings = new Set<QueryBinding>();

    private readonly queryExecutionHost: QueryExecutionHost = {
        assertRunning: () => {
            this.assertRunning();
        },
        structureVersion: () => {
            return this.structureVersion;
        },
        queryCache: (binding) => {
            return this.queryCache(binding);
        },
        matches: (binding, entity) => {
            return this.matches(binding, entity);
        },
        testPredicate: (predicate, entity) => {
            return this.testPredicate(predicate, entity);
        },
        enterQuery: (stable) => {
            this.queryDepth++;

            if (stable) {
                this.stableDepth++;
            }
        },
        leaveQuery: (stable) => {
            if (stable) {
                this.stableDepth--;
            }

            this.queryDepth--;
        },
    };

    private readonly querySelectionHost: QuerySelectionHost = {
        assertRunning: () => {
            this.assertRunning();
        },
        assertMutable: () => {
            this.assertMutable();
        },
        epoch: () => {
            return this.epoch;
        },
        queryCache: (binding) => {
            return this.queryCache(binding);
        },
        matches: (binding, entity) => {
            return this.matches(binding, entity);
        },
        testPredicate: (predicate, entity) => {
            return this.testPredicate(predicate, entity);
        },
        resolveEntity: (ref, staleAllowed) => {
            return this.entityRef(ref, staleAllowed);
        },
        runQuery: (binding, callback, dataMode, stable, predicate) => {
            return this.runQuery(binding, callback, dataMode, stable, predicate);
        },
    };

    private readonly entityCopyHost: EntityCopyHost = {
        assertEntity: (entity) => {
            this.assertEntity(entity);
        },
        resolveEntityRef: (reference) => {
            return this.entityRef(reference)!;
        },
        store: (definition) => {
            return this.store(definition);
        },
        allStores: () => {
            return this.storeRegistry.values();
        },
        withStable: (operation) => {
            this.stableDepth++;

            try {
                return operation();
            } finally {
                this.stableDepth--;
            }
        },
        deleteStore: (id, store) => {
            return this.deleteStore(id, store);
        },
        install: (id, store, value) => {
            this.install(id, store, value);
        },
        isAlive: (gid) => {
            return this.isAlive(gid);
        },
        ensureMulti: (entity, store) => {
            this.multi(entity, store.def as MultiDef<object>);
        },
        addPreparedMulti: (entity, store, value) => {
            const multi = this.multi(entity, store.def as MultiDef<object>);
            multi.addPrepared(value);
        },
        addInverse: (store, id, targets) => {
            this.addInverse(store, id, targets);
        },
        createEntity: () => {
            return this.newEntity();
        },
        destroyEntity: (entity) => {
            entity.destroy();
        },
        destroyEntities: (entities) => {
            this.destroyEntities(entities);
        },
    };

    private structureVersion = 0;

    private stableDepth = 0;

    private readonly relationIndex = new RelationIndex();

    private relationScans?: WeakMap<RelationScanCursor, RelationScanPosition>;

    private readonly resources = new ResourceRegistry({
        assertOpen: () => {
            this.assertOpen();
        },
        invoke: (operation) => {
            return this.invoke(operation);
        },
    });

    private initialized = false;

    private disposed = false;

    private disposing = false;

    private mutating = false;

    private queryDepth = 0;

    private callbackDepth = 0;

    private phaseDepth = 0;

    /** Собирает каталог по таблицам мира только при явном запросе. */
    getCatalog(): WorldCatalog {
        const declared = this.types.getDefinitions();
        const events = new Map(
            declared.events.map((def) => {
                return [def.key, def];
            }),
        );
        const resources = new Map(
            declared.resources.map((def) => {
                return [def.key, def];
            }),
        );

        for (const def of this.events.getDefinitions()) {
            events.set(def.key, def);
        }

        for (const entry of this.resources.values()) {
            if (entry.def.kind === 'resource') {
                resources.set(entry.def.key, entry.def as ResourceDef<any>);
            }
        }

        const states = this.state.getDefinitions();

        // Алиасы состояний также доступны как ресурсы и события.
        for (const state of states) {
            resources.set(state.resource.key, state.resource);
            events.set(state.changedEvent.key, state.changedEvent);
        }

        return {
            descriptors: Array.from(this.storeRegistry.values(), (store) => {
                return store.def;
            }),
            resources: [...resources.values()],
            events: [...events.values()],
            states,
            systems: this.systems.getRegistrations(),
        };
    }

    get entityCount(): number {
        let n = 0;

        for (const e of this.entitySlots.values()) {
            if (e) {
                n++;
            }
        }

        return n;
    }

    /** @internal Lifetime/composition version for safe validation/cache fast path. */
    get structuralVersion(): number {
        return this.structureVersion;
    }

    /** Поколение мира меняется при сбросе и загрузке. */
    get entityEpoch(): number {
        return this.epoch;
    }

    /** Мир больше не принимает операции после освобождения. */
    get isDisposed(): boolean {
        return this.disposed;
    }

    /** Читает текущие живые сущности с ограничением числа проверенных слотов. */
    scanEntities(options: EntityScanOptions = {}): EntityScanResult {
        this.assertOpen();
        const { cursor, limit = 100, maxVisited = 1000 } = options;

        if (
            !Number.isSafeInteger(limit) ||
            limit < 1 ||
            !Number.isSafeInteger(maxVisited) ||
            maxVisited < 1
        ) {
            throw new RangeError('Scan limits must be positive safe integers');
        }

        if (
            cursor &&
            (cursor.world !== this.identity ||
                cursor.version !== this.structureVersion ||
                !Number.isSafeInteger(cursor.offset) ||
                cursor.offset < 0 ||
                cursor.offset > this.entitySlots.length)
        ) {
            throw new RangeError('Invalid or stale entity scan cursor');
        }

        let offset = cursor?.offset ?? 0;
        let visited = 0;
        const entities: Entity[] = [];

        while (
            offset < this.entitySlots.length &&
            visited < maxVisited &&
            entities.length < limit
        ) {
            const entity = this.entitySlots.get(offset++);

            visited++;

            if (entity) {
                entities.push(entity);
            }
        }

        const complete = offset === this.entitySlots.length;

        return {
            entities,
            nextCursor: complete
                ? null
                : { offset, version: this.structureVersion, world: this.identity },
            visited,
            structuralVersion: this.structureVersion,
            complete,
        };
    }

    assertOpen(): void {
        if (this.disposed) {
            throw new Error('World disposed');
        }
    }

    private assertMutable(): void {
        this.assertOpen();

        if (this.mutating) {
            throw new Error('World teardown/load in progress');
        }

        if (this.stableDepth) {
            throw new Error('Structural mutation is forbidden in a stable query');
        }
    }

    private changedStructure(): void {
        this.structureVersion++;

        if (this.cachedBindings.size) {
            for (const binding of this.cachedBindings) {
                binding.cache = undefined;
            }

            this.cachedBindings.clear();
        }
    }

    private assertSafePoint(): void {
        if (
            this.queryDepth ||
            this.callbackDepth ||
            this.phaseDepth ||
            this.systems.isExecuting ||
            this.events.isReading ||
            this.state.isDispatching
        ) {
            throw new Error('Operation requires safe point outside Query and callbacks');
        }
    }

    private invoke<T>(callback: () => T): T {
        this.callbackDepth++;

        try {
            return callback();
        } finally {
            this.callbackDepth--;
        }
    }

    private phase(callback: () => void): void {
        this.phaseDepth++;

        try {
            callback();
        } finally {
            this.phaseDepth--;
        }
    }

    initialize(): void {
        this.assertMutable();

        if (this.initialized) {
            throw new Error('World already initialized');
        }

        try {
            this.phase(() => {
                return this.features.initialize();
            });
            this.initialized = true;
        } catch (error) {
            try {
                this.dispose();
            } catch (cleanup) {
                throw new AggregateError([error, cleanup], 'World initialization failed');
            }

            throw error;
        }
    }

    addFeature(feature: FeatureDef): this {
        this.assertMutable();
        this.features.add(feature);

        return this;
    }

    update(dt: number): void {
        this.assertRunning();
        this.phase(() => {
            this.systems.update(dt);
            this.state.dispatch();
        });
    }

    fixed(dt: number): void {
        this.assertRunning();
        this.phase(() => {
            return this.systems.fixed(dt);
        });
    }

    late(dt: number): void {
        this.assertRunning();
        this.phase(() => {
            this.systems.late(dt);
            this.state.dispatch();
        });
    }

    render(dt: number): void {
        this.assertRunning();
        this.phase(() => {
            return this.systems.render(dt);
        });
    }

    private assertRunning(): void {
        this.assertOpen();

        if (!this.initialized) {
            throw new Error('World not initialized');
        }
    }

    newEntity<const D extends readonly ComponentToken[]>(
        ...entries: ComponentEntries<D>
    ): Entity {
        this.assertMutable();

        const entity = this.entitySlots.create((id, generation) => {
            return new Entity(this, id, generation, this.epoch);
        });
        this.changedStructure();

        if (entries.length) {
            try {
                this.setMany<D>(entity, ...entries);
            } catch (error) {
                try {
                    entity.destroy();
                } catch (cleanup) {
                    throw new AggregateError(
                        [error, cleanup],
                        'NewEntity rollback failed',
                    );
                }

                throw error;
            }
        }

        return entity;
    }

    /** @internal Stable lock is checked even for an empty batch operation. */
    assertStructural(): void {
        this.assertMutable();
    }

    /** @internal Validates batch descriptors before iteration and before invoking data predicates. */
    checkBatch(types: readonly EntityTypeDef[], kind?: 'component' | 'tag'): void {
        this.assertMutable();

        for (const type of types) {
            this.store(type);

            if (kind && type.kind !== kind) {
                throw new TypeError(`Batch requires ${kind} descriptors`);
            }
        }
    }

    /** Создаёт batch; при ошибке initializer удаляет все созданные этим вызовом entities. */
    newEntities(
        count: number,
        initialize?: (entity: Entity, index: number) => void,
    ): readonly Entity[] {
        return runNewEntities(
            {
                assertMutable: () => {
                    this.assertMutable();
                },
                newEntity: () => {
                    return this.newEntity();
                },
                invoke: (callback) => {
                    return this.invoke(callback);
                },
                destroyEntities: (entities) => {
                    return this.destroyEntities(entities);
                },
            },
            count,
            initialize,
        );
    }

    /** Независимый массив wrappers; ID не заменяет проверку lifetime. */
    getEntities(): readonly Entity[] {
        this.assertOpen();

        return this.entitySlots.values().filter((entity): entity is Entity => {
            return entity !== undefined;
        });
    }

    private entityRef(value: EntityRef, staleAllowed = false): Entity | undefined {
        const gid = value instanceof Entity ? value.gid : value;

        if (gid.world !== this.identity) {
            throw new Error('Foreign entity');
        }

        const entity = this.resolve(gid);

        if (!entity && !staleAllowed) {
            throw new Error('Stale entity');
        }

        return entity;
    }

    /** Удаляет уникальные живые entities; stale ссылки своего мира пропускаются. */
    destroyEntities(values: Iterable<EntityRef>): number {
        return runDestroyEntities(
            {
                assertMutable: () => {
                    this.assertMutable();
                },
                resolveEntityRef: (value, staleAllowed) => {
                    return this.entityRef(value, staleAllowed);
                },
                destroyEntity: (entity) => {
                    entity.destroy();
                },
            },
            values,
        );
    }

    destroyAllEntities(): number {
        this.assertMutable();

        return this.destroyEntities(this.getEntities());
    }

    /** @internal Внешний GID материализуется лениво и остаётся immutable на lifetime. */
    makeGid(id: number, generation: number, epoch: number): EntityGID {
        return Object.freeze({ world: this.identity, epoch, id, generation });
    }

    isAlive(gid: EntityGID): boolean {
        return (
            !this.disposed &&
            gid.world === this.identity &&
            gid.epoch === this.epoch &&
            this.entitySlots.getGeneration(gid.id) === gid.generation &&
            this.entitySlots.get(gid.id) !== undefined
        );
    }

    resolve(gid: EntityGID): Entity | undefined {
        return this.isAlive(gid) ? this.entitySlots.get(gid.id) : undefined;
    }

    isEntityAlive(entity: Entity): boolean {
        return (
            !this.disposed &&
            entity.belongsTo(this) &&
            entity.epoch === this.epoch &&
            this.entitySlots.get(entity.id) === entity &&
            this.entitySlots.getGeneration(entity.id) === entity.generation
        );
    }

    assertEntity(entity: Entity): void {
        this.assertOpen();

        if (this.mutating) {
            throw new Error('World teardown/load in progress');
        }

        if (!this.isEntityAlive(entity)) {
            throw new Error('Stale or foreign entity');
        }
    }

    destroy(entity: Entity): void {
        this.assertMutable();

        if (!entity.isAlive) {
            if (entity.gid.world !== this.identity) {
                throw new Error('Foreign entity');
            }

            return;
        }

        this.assertEntity(entity);

        const id = entity.id;

        this.entitySlots.invalidate(id);
        this.changedStructure();

        const errors: unknown[] = [];

        for (const store of this.storeRegistry.values()) {
            try {
                this.deleteStore(id, store);
            } catch (e) {
                errors.push(e);
            }
        }

        for (const store of this.storeRegistry.values()) {
            if (store.def.kind !== 'relation') {
                continue;
            }

            const def = store.def as RelationDef;
            const reverse = this.relationIndex.sources(store.def.key, id);

            for (const source of [...(reverse ?? [])]) {
                const links = store.values.get(source) as EntityGID[] | undefined;

                if (
                    !links?.some((g) => {
                        return g.id === id && g.generation === entity.gid.generation;
                    })
                ) {
                    continue;
                }

                try {
                    if (def.onTargetDelete === 'destroy-source') {
                        const e = this.entitySlots.get(source);

                        if (e) {
                            this.destroy(e);
                        }
                    } else {
                        const remaining = links.filter((g) => {
                            return g.id !== id || g.generation !== entity.gid.generation;
                        });

                        this.removeInverse(store, source, links);

                        if (remaining.length) {
                            store.values.set(source, remaining);
                            this.addInverse(store, source, remaining);
                        } else {
                            this.deleteStore(source, store);
                        }
                    }
                } catch (e) {
                    errors.push(e);
                }
            }
        }

        this.entitySlots.recycle(id);

        if (errors.length) {
            throw new AggregateError(errors, 'Entity cleanup failed');
        }
    }

    /** Типизированные closures стирают T только на границе heterogeneous store. */
    registerValue<T extends object>(def: ComponentDef<T> | MultiDef<T>): void {
        this.assertMutable();

        if (this.storeRegistry.has(def.key)) {
            return;
        }

        this.register(
            createValueStore(def, this.storeRegistry.size, {
                invoke: <T>(operation: () => T): T => {
                    return this.invoke(operation);
                },
            }),
        );
    }

    registerSimple(def: TagDef | RelationDef): void {
        this.assertMutable();

        if (this.storeRegistry.has(def.key)) {
            return;
        }

        this.register(createSimpleStore(def, this.storeRegistry.size));
    }
    private register(store: Store): void {
        this.storeRegistry.register(store);
    }

    private store(def: EntityTypeDef): Store {
        return this.storeRegistry.get(def);
    }

    private presence(store: Store, id: number, present: boolean): void {
        if (setStorePresence(store, id, present)) {
            this.changedStructure();
        }
    }

    has(id: number, def: EntityTypeDef): boolean {
        const store = this.store(def);

        return ((store.bits[id >>> 5] ?? 0) & (1 << (id & 31))) !== 0;
    }

    add<T extends object>(entity: Entity, def: ComponentDef<T>): T {
        this.ensure(entity, def);

        const store = this.store(def);

        return store.values.get(entity.id) as T;
    }

    /** Добавляет defaults без материализации numeric Ref-view. */
    ensure<T extends object>(entity: Entity, def: ComponentDef<T>): void {
        this.assertMutable();
        this.assertEntity(entity);

        const store = this.store(def);

        if (store.values.has(entity.id)) {
            return;
        }

        if (store.numeric && !def.onAdd) {
            store.numeric.ensure(entity.id);
            this.presence(store, entity.id, true);

            return;
        }

        this.install(entity.id, store, store.create());
    }

    private install(id: number, store: Store, value: unknown): void {
        installStoreValue(store, id, value);
        this.presence(store, id, true);
    }

    set<T extends object>(entity: Entity, def: ComponentDef<T>, value: NoInfer<T>): void {
        this.assertMutable();
        this.assertEntity(entity);

        const store = this.store(def);
        const copy = store.copy(value);

        store.numeric?.validate(copy as NumericRecord<NumericSchema>);
        this.deleteStore(entity.id, store);
        this.install(entity.id, store, copy);
    }

    /** Валидирует и клонирует весь набор до первой замены; hooks применения не транзакционны. */
    setMany<const D extends readonly ComponentToken[]>(
        entity: Entity,
        ...entries: ComponentEntries<D>
    ): void {
        runSetMany(
            {
                assertMutable: () => {
                    this.assertMutable();
                },
                assertEntity: (value) => {
                    this.assertEntity(value);
                },
                store: (def) => {
                    return this.store(def);
                },
                enterStable: () => {
                    this.stableDepth++;
                },
                exitStable: () => {
                    this.stableDepth--;
                },
                deleteStore: (id, store) => {
                    this.deleteStore(id, store);
                },
                install: (id, store, value) => {
                    this.install(id, store, value);
                },
            },
            entity,
            entries,
        );
    }

    addMany(entity: Entity, defs: readonly ComponentToken[]): void {
        runAddMany(
            {
                assertMutable: () => {
                    this.assertMutable();
                },
                assertEntity: (value) => {
                    this.assertEntity(value);
                },
                store: (def) => {
                    return this.store(def);
                },
                ensure: (value, def) => {
                    this.ensure(value, def);
                },
            },
            entity,
            defs,
        );
    }

    deleteMany(entity: Entity, defs: readonly EntityTypeDef[]): number {
        return runDeleteMany(
            {
                assertMutable: () => {
                    this.assertMutable();
                },
                assertEntity: (value) => {
                    this.assertEntity(value);
                },
                store: (def) => {
                    return this.store(def);
                },
                deleteStore: (id, store) => {
                    this.deleteStore(id, store);
                },
            },
            entity,
            defs,
        );
    }

    /** Copies владеют только логическими данными; clone hooks исполняются без structural mutations. */
    /** Copies logical values while retaining World-owned entity and store operations. */
    copy(
        sourceRef: EntityRef,
        targetRef: EntityRef,
        ...types: readonly EntityTypeDef[]
    ): Entity {
        this.assertMutable();
        return copyEntityData(sourceRef, targetRef, types, this.entityCopyHost);
    }

    /** Clone failure releases the newly created entity. */
    clone(sourceRef: EntityRef, ...types: readonly EntityTypeDef[]): Entity {
        this.assertMutable();
        return cloneEntityData(this.entityRef(sourceRef)!, types, this.entityCopyHost);
    }

    cloneEntities(
        values: Iterable<EntityRef>,
        ...types: readonly EntityTypeDef[]
    ): readonly Entity[] {
        this.assertMutable();
        return cloneEntityBatch(values, types, this.entityCopyHost);
    }
    ref<T extends object>(id: number, def: ComponentDef<T>): T {
        const store = this.store(def);
        const value = store.values.get(id);

        if (value === undefined) {
            throw new Error('Component absent');
        }

        return value as T;
    }

    setTag(id: number, def: TagDef): void {
        this.assertMutable();

        const store = this.store(def);

        store.values.set(id, true);
        this.presence(store, id, true);
    }

    delete(id: number, def: EntityTypeDef): boolean {
        this.assertMutable();

        return this.deleteStore(id, this.store(def));
    }

    private deleteStore(id: number, store: Store): boolean {
        if (!store.values.has(id)) {
            return false;
        }

        const value = store.numeric
            ? store.deletePayload
                ? store.numeric.snapshot(id)
                : undefined
            : store.values.get(id);

        store.values.delete(id);
        this.presence(store, id, false);

        if (store.def.kind === 'relation') {
            this.removeInverse(store, id, value as EntityGID[]);
        }

        if (store.def.kind === 'multi') {
            (value as MultiValue<object>).release();
        } else {
            store.remove(value);
        }

        return true;
    }

    multi<T extends object>(entity: Entity, def: MultiDef<T>): MultiValue<T> {
        this.assertEntity(entity);

        const store = this.store(def);

        if (!store.values.has(entity.id)) {
            this.assertMutable();

            const multi = new MultiValue(
                def,
                () => {
                    entity.assertAlive();

                    if (store.values.get(entity.id) !== multi) {
                        throw new Error('Multi removed or stale');
                    }
                },
                (value) => {
                    return store.observe(value);
                },
                (action) => {
                    return this.invoke(action);
                },
            );

            store.values.set(entity.id, multi);
            this.presence(store, entity.id, true);
        }

        return store.values.get(entity.id) as MultiValue<T>;
    }

    link(entity: Entity, def: RelationDef, target: Entity | EntityGID): void {
        linkRelation(this.relationOperationsHost(), entity, def, target);
    }

    targets(id: number, def: RelationDef): readonly EntityGID[] {
        return relationTargets(this.relationOperationsHost(), id, def);
    }

    /** Читает ограниченную страницу связей без копирования всей смежности. */
    scanRelations(
        def: RelationDef,
        target: Entity | EntityGID,
        options: RelationScanOptions = {},
    ): RelationScanResult {
        return scanRelationPage(
            {
                structureVersion: this.structureVersion,
                relationIndex: this.relationIndex,
                getEntity: (id) => {
                    return this.entitySlots.get(id);
                },
                assertOpen: () => {
                    this.assertOpen();
                },
                store: (relation) => {
                    return this.store(relation);
                },
                entityRef: (value) => {
                    return this.entityRef(value);
                },
                isAlive: (gid) => {
                    return this.isAlive(gid);
                },
                getScanPosition: (cursor) => {
                    return this.relationScans?.get(cursor);
                },
                consumeScanPosition: (cursor) => {
                    this.relationScans?.delete(cursor);
                },
                putScanPosition: (cursor, position) => {
                    (this.relationScans ??= new WeakMap()).set(cursor, position);
                },
            },
            def,
            target,
            options,
        );
    }

    unlink(id: number, def: RelationDef, target?: Entity | EntityGID): boolean {
        return unlinkRelation(this.relationOperationsHost(), id, def, target);
    }

    sources(def: RelationDef, target: Entity | EntityGID): readonly Entity[] {
        return relationSources(this.relationOperationsHost(), def, target);
    }

    private neighbors(
        def: RelationDef,
        entity: Entity,
        direction: 'outgoing' | 'incoming',
    ): Entity[] {
        return relationNeighbors(this.relationOperationsHost(), def, entity, direction);
    }

    /** BFS без рекурсии, дублей и повторного входа в стартовый узел через цикл. */
    traverse(
        def: RelationDef,
        startRef: EntityRef,
        options: TraverseOptions = {},
    ): readonly Entity[] {
        this.assertOpen();

        const start = this.entityRef(startRef)!;
        const config = normalizeGraphOptions(options);

        if (def.kind !== 'relation') {
            throw new TypeError('Graph requires a relation descriptor');
        }

        this.store(def);

        return traverseGraph(
            start,
            config.direction,
            config.maxDepth,
            config.includeStart,
            (entity, direction) => {
                return this.neighbors(def, entity, direction);
            },
        );
    }

    descendants(
        def: RelationDef,
        start: EntityRef,
        options: GraphSearchOptions = {},
    ): readonly Entity[] {
        return this.traverse(def, start, { ...options, direction: 'outgoing' });
    }

    ancestors(
        def: RelationDef,
        start: EntityRef,
        options: GraphSearchOptions = {},
    ): readonly Entity[] {
        return this.traverse(def, start, { ...options, direction: 'incoming' });
    }

    /** Кратчайший путь BFS, включая endpoints; пустой массив означает отсутствие пути. */
    findPath(
        def: RelationDef,
        startRef: EntityRef,
        targetRef: EntityRef,
        options: TraverseOptions = {},
    ): readonly Entity[] {
        this.assertOpen();

        const start = this.entityRef(startRef)!;
        const target = this.entityRef(targetRef)!;
        const config = normalizeGraphOptions(options);

        if (def.kind !== 'relation') {
            throw new TypeError('Graph requires a relation descriptor');
        }

        this.store(def);

        return findGraphPath(
            start,
            target,
            config.direction,
            config.maxDepth,
            config.includeStart,
            (entity, direction) => {
                return this.neighbors(def, entity, direction);
            },
        );
    }

    hasPath(
        def: RelationDef,
        source: EntityRef,
        target: EntityRef,
        options: TraverseOptions = {},
    ): boolean {
        return this.findPath(def, source, target, options).length > 0;
    }

    private addInverse(
        store: Store,
        source: number,
        targets: readonly EntityGID[],
    ): void {
        this.relationIndex.add(store.def.key, source, targets);
    }

    private removeInverse(
        store: Store,
        source: number,
        targets: readonly EntityGID[],
    ): void {
        this.relationIndex.remove(store.def.key, source, targets);
    }

    private relationOperationsHost() {
        return {
            identity: this.identity,
            epoch: this.epoch,
            entitySlots: this.entitySlots,
            relationIndex: this.relationIndex,
            assertMutable: () => {
                this.assertMutable();
            },
            assertEntity: (entity: Entity) => {
                this.assertEntity(entity);
            },
            isAlive: (gid: EntityGID) => {
                return this.isAlive(gid);
            },
            store: (def: RelationDef) => {
                return this.store(def);
            },
            changedStructure: () => {
                this.changedStructure();
            },
            removeInverse: (store: Store, source: number, targets: readonly EntityGID[]) => {
                this.removeInverse(store, source, targets);
            },
            addInverse: (store: Store, source: number, targets: readonly EntityGID[]) => {
                this.addInverse(store, source, targets);
            },
            presence: (store: Store, id: number, present: boolean) => {
                this.presence(store, id, present);
            },
            deleteStore: (id: number, store: Store) => {
                return this.deleteStore(id, store);
            },
            resolve: (gid: EntityGID) => {
                return this.resolve(gid);
            },
        };
    }

    /** Компилирует bitmap-expression; graph masks переиспользуются до structural mutation. */
    private compileFilter(filter: QueryFilter): BoundFilter {
        return compileQueryFilter(filter, {
            identity: this.identity,
            getStore: (def) => {
                return this.store(def);
            },
            getEntity: (id) => {
                return this.entitySlots.get(id);
            },
            getEntityCount: () => {
                return this.entitySlots.length;
            },
            resolve: (gid) => {
                return this.resolve(gid);
            },
            getStructureVersion: () => {
                return this.structureVersion;
            },
            neighbors: (def, entity, direction) => {
                return this.neighbors(def, entity, direction);
            },
        });
    }
    query<const F extends readonly QueryFilter[]>(
        ...filters: F
    ): Query<SelectedComponents<F>> {
        this.assertOpen();
        // Shared binding исключает удержание каждой временной Query, создаваемой пользователем в Update.
        const prepared = prepareQueryBinding(
            filters,
            (def) => {
                return this.store(def);
            },
            (filter) => {
                return this.compileFilter(filter);
            },
        );
        let binding = this.queryBindings.get(prepared.key);

        if (binding?.query) {
            return binding.query as unknown as Query<SelectedComponents<F>>;
        }

        binding = prepared.createBinding();

        const query = new Query<SelectedComponents<F>>(this, binding);

        binding.query = query as unknown as Query;
        this.queryBindings.set(prepared.key, binding);

        return query;
    }

    /** Snapshot заменяется целиком: nested SAMEQUERY не меняет snapshot внешнего прохода. */
    private queryCache(binding: QueryBinding): QueryCache {
        if (binding.cache?.version === this.structureVersion) {
            return binding.cache;
        }
        const cache = buildQueryCache(
            binding,
            this.structureVersion,
            this.entitySlots.length,
            (id) => {
                return this.entitySlots.get(id);
            },
        );
        this.cachedBindings.add(binding);

        return cache;
    }

    private matches(binding: QueryBinding, entity: Entity): boolean {
        return matchesQueryBinding(binding, entity, (value) => {
            return this.isEntityAlive(value);
        });
    }

    /** @internal Один version check сохраняет mutation contract без повторных bitmap scans. */
    runEntityComponents(
        binding: QueryBinding,
        callback: (entity: Entity, ...values: unknown[]) => void,
        stable: boolean,
        predicate?: EntityPredicate,
    ): void {
        executeEntityComponents(
            binding,
            callback,
            stable,
            predicate,
            this.queryExecutionHost,
        );
    }
    /** @internal Между next нет блокировок: Reset/Load инвалидирует начатый iterator. */
    iterateQuery(
        binding: QueryBinding,
        predicate?: EntityPredicate,
    ): IterableIterator<Entity, undefined, unknown> {
        return iterateQuerySelection(binding, predicate, this.querySelectionHost);
    }

    /** @internal Один version check сохраняет mutation contract без повторных bitmap scans. */
    runQuery(
        binding: QueryBinding,
        callback: ((entity: Entity) => void) | ((...values: unknown[]) => void),
        dataMode: boolean,
        stable: boolean,
        predicate?: EntityPredicate,
    ): void {
        executeQuery(
            binding,
            callback,
            stable,
            !dataMode,
            predicate,
            this.queryExecutionHost,
        );
    }
    /** @internal Column mode не создаёт numeric Ref-views и блокирует структурные операции. */
    runColumns(
        binding: QueryBinding,
        callback: (ids: EntityIds, ...columns: unknown[]) => void,
        predicate?: EntityPredicate,
    ): void {
        executeColumns(binding, callback, predicate, this.queryExecutionHost);
    }
    /** @internal Предикат должен быть синхронным; structural mutations запрещены на время проверки. */
    testPredicate(predicate: EntityPredicate, entity: Entity): boolean {
        this.stableDepth++;
        this.queryDepth++;

        try {
            const result = predicate(entity);

            if (typeof result !== 'boolean') {
                throw new TypeError('Where predicate must return boolean');
            }

            return result;
        } finally {
            this.queryDepth--;
            this.stableDepth--;
        }
    }

    /** @internal Terminals без Where используют готовый cache, с Where коротко замыкаются по limit. */
    selectQuery(
        binding: QueryBinding,
        predicate?: EntityPredicate,
        limit = Infinity,
        countOnly = false,
    ): readonly Entity[] | number {
        return selectQuerySelection(
            binding,
            predicate,
            limit,
            countOnly,
            this.querySelectionHost,
        );
    }

    queryContains(
        binding: QueryBinding,
        ref: EntityRef,
        predicate?: EntityPredicate,
    ): boolean {
        return queryContainsSelection(binding, ref, predicate, this.querySelectionHost);
    }

    applyQuery(
        binding: QueryBinding,
        predicate: EntityPredicate | undefined,
        action: (entity: Entity) => unknown,
        continueCleanup = false,
    ): number {
        return applyQuerySelection(
            binding,
            predicate,
            action,
            continueCleanup,
            this.querySelectionHost,
        );
    }

    setResource<T>(def: ResourceDef<T>, value: NoInfer<T>, owned = true): void {
        this.resources.set(def, value, owned);
    }

    getResource<T>(def: ResourceDef<T>): T {
        return this.resources.get(def);
    }

    tryGetResource<T>(def: ResourceDef<T>): T | undefined {
        return this.resources.tryGet(def);
    }

    deleteResource<T>(def: ResourceDef<T>): boolean {
        return this.resources.delete(def);
    }
    sendEvent<T>(def: EventDef<T>, value: NoInfer<T>): void {
        this.assertOpen();
        this.invoke(() => {
            return this.events.sendEvent(def, value);
        });
    }

    registerEventReceiver<T>(def: EventDef<T>): EventReceiver<T> {
        this.assertOpen();

        return this.events.registerEventReceiver(def);
    }

    deleteEventReceiver<T>(receiver: EventReceiver<T>): void {
        this.events.deleteEventReceiver(receiver);
    }

    /** Snapshot хранит только явно именованные stableId descriptors. */
    save(): string {
        this.assertMutable();
        this.assertSafePoint();

        const snapshot = createSnapshot({
            entities: this.entitySlots.values().flatMap((entity) => {
                return entity
                    ? [{ id: entity.id, generation: entity.gid.generation }]
                    : [];
            }),
            generations: this.entitySlots.allGenerations(),
            stores: () => {
                return Array.from(this.storeRegistry.values(), (store) => ({
                    handle: store,
                    stableId: store.def.stableId,
                    kind: store.def.kind,
                    has: (id: number) => {
                        return store.values.has(id);
                    },
                    get: (id: number) => {
                        return store.values.get(id);
                    },
                    write: (value: unknown, context: CodecContext) => {
                        return store.write(value, context);
                    },
                }));
            },
            resources: () => {
                return Array.from(this.resources.values(), (entry) => ({
                    stableId: entry.def.stableId,
                    owned: entry.owned,
                    write: (context: CodecContext) => {
                        return entry.write(context);
                    },
                }));
            },
            createCodecContext: () => {
                return this.context(
                    this.epoch,
                    new Map(
                        this.entitySlots.values().flatMap((entity) => {
                            return entity
                                ? [[entity.id, entity.gid.generation] as const]
                                : [];
                        }),
                    ),
                );
            },
            saveState: (context: CodecContext) => {
                return this.invoke(() => {
                    return this.state.save(context);
                });
            },
        });

        return serializeSnapshot(snapshot);
    }

    /** Валидирует snapshot и codecs до очистки. Ошибки user hooks после очистки оставляют пустой мир. */
    load(json: string, onRestored?: (world: World) => void): void {
        this.assertMutable();
        this.assertSafePoint();

        const header = validateSnapshotHeader(JSON.parse(json) as unknown);
        const epoch = this.epoch + 1;
        const prepared = prepareSnapshotLoad<Store, ResourceEntry>(header, epoch, {
            createCodecContext: (nextEpoch, ids) => {
                return this.context(nextEpoch, ids);
            },
            resolveStore: (stableId) => {
                const store = this.storeRegistry.getByStableId(stableId);

                if (!store) {
                    return undefined;
                }

                if (store.def.kind === 'tag') {
                    return { kind: 'tag', handle: store };
                }

                if (store.def.kind === 'relation') {
                    return {
                        kind: 'relation',
                        many: (store.def as RelationDef).many ?? false,
                        handle: store,
                        read: store.read,
                    };
                }

                return {
                    kind: store.def.kind,
                    handle: store,
                    read: store.read,
                };
            },
            prepareState: (value, context) => {
                return this.invoke(() => {
                    return this.state.prepareLoad(value, context);
                });
            },
            resolveOwnedResource: (stableId) => {
                const entry = this.resources.findOwnedStableId(stableId);

                return entry ? { handle: entry, read: entry.read } : undefined;
            },
            countOwnedStableResources: () => {
                return this.resources.countOwnedStableIds();
            },
        });
        const {
            generations,
            entityGenerations: ids,
            applyState,
            resourceUpdates,
        } = prepared;

        this.reset();
        this.epoch = epoch;

        try {
            const table = reconstructSnapshotEntityTable(
                generations,
                ids,
                epoch,
                (id, generation, entityEpoch) => {
                    return new Entity(this, id, generation, entityEpoch);
                },
            );
            this.entitySlots.replace(table.generations, table.entities, table.free);

            // Bare entities тоже меняют query membership, даже если ни одного component payload нет.
            this.changedStructure();

            restoreSnapshotPayload(
                prepared.entities,
                resourceUpdates,
                applyState,
                () => {
                    return onRestored?.(this);
                },
                {
                    entity: (id) => {
                        return this.entitySlots.get(id)!;
                    },
                    createMulti: (entity, definition) => {
                        return this.multi(entity, definition);
                    },
                    install: (id, store, value) => {
                        this.install(id, store, value);
                    },
                    addInverse: (store, source, targets) => {
                        this.addInverse(store, source, targets);
                    },
                    replaceResource: (resource, value) => {
                        resource.replace(value);
                    },
                    invoke: (action) => {
                        return this.invoke(action);
                    },
                },
            );
        } catch (error) {
            try {
                this.reset();
            } catch (cleanup) {
                throw new AggregateError(
                    [error, cleanup],
                    'Load failed; cleanup also failed',
                );
            }

            throw error;
        }
    }

    private context(epoch: number, ids: ReadonlyMap<number, number>): CodecContext {
        return {
            encodeGid: (gid) => {
                if (
                    gid.world !== this.identity ||
                    gid.epoch !== epoch ||
                    ids.get(gid.id) !== gid.generation
                ) {
                    throw new Error('Cannot encode stale/foreign GID');
                }

                return { id: gid.id, generation: gid.generation };
            },
            decodeGid: (raw) => {
                if (
                    !record(raw) ||
                    !integer(raw.id) ||
                    !integer(raw.generation) ||
                    ids.get(raw.id) !== raw.generation
                ) {
                    throw new Error('Invalid snapshot GID');
                }

                return Object.freeze({
                    world: this.identity,
                    epoch,
                    id: raw.id,
                    generation: raw.generation,
                });
            },
        };
    }

    /** Сбрасывает entities/events, оставляя системы, resources и bound state instances. */
    reset(): void {
        this.assertMutable();
        this.assertSafePoint();
        this.mutating = true;

        const errors: unknown[] = [];

        this.entitySlots.clear();
        this.epoch++;
        this.changedStructure();

        try {
            for (const store of this.storeRegistry.values()) {
                for (const id of [...store.values.keys()]) {
                    try {
                        this.deleteStore(id, store);
                    } catch (e) {
                        errors.push(e);
                    }
                }

                store.bits.fill(0);
            }

            this.relationIndex.clear();
            this.events.clear();
        } finally {
            this.mutating = false;
        }

        if (errors.length) {
            throw new AggregateError(errors, 'World reset failed');
        }
    }

    dispose(): void {
        if (this.disposed || this.disposing) {
            return;
        }

        this.assertSafePoint();
        this.disposing = true;

        const errors: unknown[] = [];
        const run = (action: () => void): void => {
            try {
                action();
            } catch (e) {
                errors.push(e);
            }
        };

        run(() => {
            return this.systems.dispose();
        });
        run(() => {
            return this.features.dispose();
        });
        run(() => {
            return this.state.dispose();
        });
        run(() => {
            return this.reset();
        });

        for (const [, resource] of this.resources.entries()) {
            run(() => {
                return this.resources.delete(resource.def);
            });
        }

        run(() => {
            return this.events.dispose();
        });

        for (const store of this.storeRegistry.values()) {
            run(() => {
                return store.values.clear();
            });
        }

        for (const binding of this.queryBindings.values()) {
            binding.required = [];
            binding.excluded = [];
            binding.components = [];
            binding.cache = undefined;
            binding.expression = undefined;
        }

        this.queryBindings.clear();
        this.cachedBindings.clear();
        this.storeRegistry.clear();
        this.types.clear();
        this.disposed = true;

        if (errors.length) {
            throw new AggregateError(errors, 'World dispose failed');
        }
    }
}
/** Создаёт независимый экземпляр мира. */
export function createWorld(): World {
    return new World();
}
