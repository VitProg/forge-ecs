import type {
    Codec,
    CodecContext,
    ComponentDef,
    DescriptorBase,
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
import type { StateDef } from './state.js';
import { FeatureRegistry, SystemRegistry } from './features.js';
import type { FeatureDef, SystemRegistrationInfo } from './features.js';
import { MultiValue } from './multi.js';
import { NumericSlots } from './numeric.js';
import type {
    ColumnIndex,
    QueryNumericColumns,
    NumericRecord,
    NumericSchema,
} from './numeric.js';
import type {
    ComponentData,
    ComponentEntries,
    ComponentToken,
    EntityPredicate,
    EntityRef,
    EntityTypeDef,
    GraphSearchOptions,
    QueryFilter,
    PresenceFilter,
    LogicalFilter,
    TraverseOptions,
} from './query-filters.js';

export * from './query-filters.js';

type OnlyComponents<T extends readonly EntityTypeDef[]> = number extends T['length']
    ? Extract<T[number], { readonly kind: 'component' }>[]
    : T extends readonly [
            infer H extends EntityTypeDef,
            ...infer R extends readonly EntityTypeDef[],
        ]
      ? H extends { readonly kind: 'component' }
          ? [H, ...OnlyComponents<R>]
          : OnlyComponents<R>
      : [];

type SelectedComponents<F extends readonly QueryFilter[]> = number extends F['length']
    ? readonly EntityTypeDef[]
    : F extends readonly [
            infer H extends QueryFilter,
            ...infer R extends readonly QueryFilter[],
        ]
      ? H extends PresenceFilter<infer T, 'all'>
          ? [...OnlyComponents<T>, ...SelectedComponents<R>]
          : H extends LogicalFilter<infer Children, 'and'>
            ? [...SelectedComponents<Children>, ...SelectedComponents<R>]
            : SelectedComponents<R>
      : [];

type ComponentValues<T extends readonly EntityTypeDef[]> = {
    -readonly [K in keyof T]: T[K] extends ComponentDef<infer V> ? V : never;
};

type ColumnValues<T extends readonly EntityTypeDef[], Scope> = {
    -readonly [K in keyof T]: T[K] extends {
        readonly numeric: infer S extends NumericSchema;
    }
        ? QueryNumericColumns<S, Scope>
        : never;
};

type AllNumeric<T extends readonly EntityTypeDef[]> = T extends readonly []
    ? false
    : Exclude<T[number], { readonly numeric: NumericSchema }> extends never
      ? true
      : false;
/** Borrowed list of matching IDs does not expose mutating TypedArray methods. */
export interface EntityIds extends Iterable<number> {
    readonly length: number;

    readonly [index: number]: number;
}

/** Курсор ограниченного обхода слотов мира. */
export interface EntityScanCursor {
    readonly offset: number;
    readonly version: number;
    readonly world: symbol;
}

/** Ограничения страницы и количества проверяемых слотов. */
export interface EntityScanOptions {
    readonly cursor?: EntityScanCursor;
    readonly limit?: number;
    readonly maxVisited?: number;
}

/** Результат чтения страницы без создания запроса. */
export interface EntityScanResult {
    readonly entities: readonly Entity[];
    readonly nextCursor: EntityScanCursor | null;
    readonly visited: number;
    readonly structuralVersion: number;
    readonly complete: boolean;
}

declare const relationScanCursorBrand: unique symbol;

/** Непрозрачный одноразовый курсор обхода связей. */
export interface RelationScanCursor {
    readonly [relationScanCursorBrand]: true;
}

/** Ограничения обхода исходящих или входящих связей. */
export interface RelationScanOptions {
    readonly direction?: 'outgoing' | 'incoming';
    readonly cursor?: RelationScanCursor;
    readonly limit?: number;
    readonly maxVisited?: number;
}

/** Страница GID соседей и состояние обхода. */
export interface RelationScanResult {
    readonly targets: readonly EntityGID[];
    readonly nextCursor: RelationScanCursor | null;
    readonly visited: number;
    readonly structuralVersion: number;
    readonly complete: boolean;
}

interface RelationScanPosition {
    readonly definition: RelationDef;
    readonly entity: Entity;
    readonly direction: 'outgoing' | 'incoming';
    readonly version: number;
    readonly iterator: Iterator<number | EntityGID>;
    remaining: number;
}
/** Confirmed matching indices for a specific ForColumns callback. */
export interface QueryEntityIds<Scope> extends EntityIds {
    readonly [index: number]: ColumnIndex<Scope>;

    [Symbol.iterator](): IterableIterator<ColumnIndex<Scope>, undefined, unknown>;
}

interface ValueSlots {
    has(id: number): boolean;

    get(id: number): unknown;

    set(id: number, value: unknown): void;

    delete(id: number): unknown;

    keys(): IterableIterator<number>;

    clear(): void;
}

interface Store {
    readonly def: EntityTypeDef;

    bits: Uint32Array;

    readonly values: ValueSlots;

    readonly index: number;

    readonly numeric?: NumericSlots<NumericSchema>;

    readonly deletePayload: boolean;

    create(): unknown;

    copy(value: unknown): unknown;

    add(value: unknown): void;

    remove(value: unknown): void;

    write(value: unknown, ctx: CodecContext): unknown;

    read(value: unknown, ctx: CodecContext): unknown;

    observe(value: unknown): void;
}

interface QueryCache {
    readonly version: number;

    readonly entities: Entity[];

    readonly ids: Uint32Array;

    data?: unknown[][];

    columns?: unknown[];
}

interface QueryBinding {
    required: readonly Store[];

    excluded: readonly Store[];

    components: readonly Store[];

    cache?: QueryCache | undefined;

    query?: Query | undefined;

    expression?: BoundFilter | undefined;
}

interface BoundFilter {
    readonly key: string;

    word(index: number): number;

    test(entity: Entity): boolean;
}

interface ResourceEntry {
    readonly def: DescriptorBase;

    value: unknown;

    readonly owned: boolean;

    remove(): void;

    write(ctx: CodecContext): unknown;

    read(value: unknown, ctx: CodecContext): unknown;

    replace(value: unknown): void;
}

interface SavedEntry {
    type: string;

    value: unknown;
}

interface SavedEntity {
    id: number;

    generation: number;

    values: SavedEntry[];
}

interface Snapshot {
    version: 1;

    generations: number[];

    entities: SavedEntity[];

    state: unknown;

    resources: SavedEntry[];
}
/** Indexed storage without a Map lookup on each component read. */
class IdStore {
    private readonly slots: unknown[] = [];

    has(id: number): boolean {
        return this.slots[id] !== undefined;
    }

    get(id: number): unknown {
        return this.slots[id];
    }

    set(id: number, value: unknown): void {
        this.slots[id] = value;
    }

    delete(id: number): void {
        this.slots[id] = undefined;
    }

    clear(): void {
        this.slots.length = 0;
    }

    *keys(): IterableIterator<number> {
        for (let id = 0; id < this.slots.length; id++) {
            if (this.has(id)) {
                yield id;
            }
        }
    }
}

function record(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function integer(value: unknown): value is number {
    return Number.isSafeInteger(value) && (value as number) >= 0;
}

type FlatSchema = ReadonlyMap<string, string>;

const MAX_GENERATION = 0xffffffff;

function schemaOf(sample: unknown): FlatSchema {
    if (!record(sample)) {
        throw new Error('Explicit codec required for non-record data');
    }

    const schema = new Map<string, string>();

    for (const [key, value] of Object.entries(sample)) {
        if (value !== null && !['number', 'boolean', 'string'].includes(typeof value)) {
            throw new Error('Nested data requires explicit codec');
        }

        schema.set(key, value === null ? 'null' : typeof value);
    }

    return schema;
}

function flat(value: unknown, sample: unknown): unknown {
    return checkFlat(value, schemaOf(sample));
}

function checkFlat(value: unknown, schema: FlatSchema): object {
    if (!record(value) || schema.size !== Object.keys(value).length) {
        throw new Error('Snapshot fields mismatch');
    }

    for (const [key, expected] of schema) {
        const actual = value[key];

        if (
            !Object.hasOwn(value, key) ||
            (expected === 'null' ? actual !== null : typeof actual !== expected)
        ) {
            throw new Error('Snapshot field type mismatch');
        }

        if (typeof actual === 'number' && !Number.isFinite(actual)) {
            throw new Error('Snapshot number must be finite');
        }
    }

    return { ...value };
}
/** Explicit flat-record schema allows loading a snapshot into a completely new world without calling the factory. */
export function flatCodec<T extends object>(template: T): Codec<T> {
    const schema = schemaOf(template);

    return {
        write: (value) => {
            return checkFlat(value, schema);
        },
        read: (value) => {
            return checkFlat(value, schema) as T;
        },
    };
}

/** Снимок определений, доступных в конкретном мире. */
export interface WorldCatalog {
    readonly descriptors: readonly EntityTypeDef[];
    readonly resources: readonly ResourceDef<any>[];
    readonly events: readonly EventDef<any>[];
    readonly states: readonly StateDef<any, any, any, any>[];
    readonly systems: readonly SystemRegistrationInfo[];
}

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

/** A wrapper is never reused for another lifetime. */
export class Entity {
    readonly id: number;

    readonly generation: number;

    readonly epoch: number;

    private cachedGid: EntityGID | undefined;

    private validatedVersion = -1;

    /** Numeric internal constructor does not create a GID before the first external access. */
    constructor(
        private readonly world: World,
        gidOrId: EntityGID | number,
        generation = 0,
        epoch = 0,
    ) {
        this.id = typeof gidOrId === 'number' ? gidOrId : gidOrId.id;
        this.generation = typeof gidOrId === 'number' ? generation : gidOrId.generation;
        this.epoch = typeof gidOrId === 'number' ? epoch : gidOrId.epoch;
        this.cachedGid = typeof gidOrId === 'number' ? undefined : gidOrId;
    }

    get gid(): EntityGID {
        return (this.cachedGid ??= this.world.makeGid(
            this.id,
            this.generation,
            this.epoch,
        ));
    }

    get isAlive(): boolean {
        return this.world.isEntityAlive(this);
    }

    /** @internal Checks identity without GID materialization. */
    belongsTo(world: World): boolean {
        return this.world === world;
    }

    assertAlive(): void {
        const version = this.world.structuralVersion;

        if (this.validatedVersion !== version) {
            this.world.assertEntity(this);
            this.validatedVersion = version;
        }
    }

    has(def: EntityTypeDef): boolean {
        this.assertAlive();

        return this.world.has(this.id, def);
    }

    add<T extends object>(def: ComponentDef<T>): T {
        return this.world.add(this, def);
    }

    ensure<T extends object>(def: ComponentDef<T>): this {
        this.world.ensure(this, def);

        return this;
    }

    set<T extends object>(def: ComponentDef<T>, value: NoInfer<T>): this {
        this.world.set(this, def, value);

        return this;
    }

    /** Sets multiple typed descriptor/value pairs after shared data validation. */
    setMany<const D extends readonly ComponentToken[]>(
        ...entries: ComponentEntries<D>
    ): this {
        this.world.setMany<D>(this, ...entries);

        return this;
    }

    /** Adds defaults for several components at once without replacing existing ones. */
    addMany(...defs: readonly ComponentToken[]): this {
        this.world.addMany(this, defs);

        return this;
    }

    /** Removes the listed types and continues cleanup after an error in one hook. */
    deleteMany(...defs: readonly EntityTypeDef[]): number {
        return this.world.deleteMany(this, defs);
    }

    hasAll(...defs: readonly EntityTypeDef[]): boolean {
        this.assertAlive();

        return defs.every((def) => {
            return this.has(def);
        });
    }

    hasAny(...defs: readonly EntityTypeDef[]): boolean {
        this.assertAlive();

        return defs.some((def) => {
            return this.has(def);
        });
    }

    /** Copies all present or specified types to another entity. */
    copyTo(target: EntityRef, ...types: readonly EntityTypeDef[]): Entity {
        return this.world.copy(this, target, ...types);
    }

    copyFrom(source: EntityRef, ...types: readonly EntityTypeDef[]): this {
        this.world.copy(source, this, ...types);

        return this;
    }

    /** Creates a new entity, copying data through clone/lifecycle descriptors. */
    clone(...types: readonly EntityTypeDef[]): Entity {
        return this.world.clone(this, ...types);
    }

    ref<T extends object>(def: ComponentDef<T>): T {
        this.assertAlive();

        return this.world.ref(this.id, def);
    }

    read<T extends object>(def: ComponentDef<T>): Readonly<T> {
        return this.ref(def);
    }

    tryGet<T extends object>(def: ComponentDef<T>): T | undefined {
        return this.has(def) ? this.ref(def) : undefined;
    }

    delete(def: EntityTypeDef): boolean {
        this.assertAlive();

        return this.world.delete(this.id, def);
    }

    setTag(def: TagDef): this {
        this.assertAlive();
        this.world.setTag(this.id, def);

        return this;
    }

    multi<T extends object>(def: MultiDef<T>): MultiValue<T> {
        this.assertAlive();

        return this.world.multi(this, def);
    }

    link(def: RelationDef, target: Entity | EntityGID): this {
        this.assertAlive();
        this.world.link(this, def, target);

        return this;
    }

    targets(def: RelationDef): readonly EntityGID[] {
        this.assertAlive();

        return this.world.targets(this.id, def);
    }

    unlink(def: RelationDef, target?: Entity | EntityGID): boolean {
        this.assertAlive();

        return this.world.unlink(this.id, def, target);
    }

    destroy(): void {
        this.world.destroy(this);
    }
}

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

/** Standalone world without Unity/React, with component Uint32 presence masks. */
export class World {
    readonly types = new TypeRegistry(this);

    readonly events = new EventBus();

    readonly state = new CoreState(this);

    readonly systems = new SystemRegistry(this);

    readonly features = new FeatureRegistry(this);

    private readonly identity = Symbol('World');

    private epoch = 0;

    private generations: number[] = [];

    private entities: (Entity | undefined)[] = [];

    private readonly free: number[] = [];

    private readonly stores = new Map<symbol, Store>();

    private readonly runtimeStores: (Store | undefined)[] = [];

    private readonly queryBindings = new Map<string, QueryBinding>();

    private readonly cachedBindings = new Set<QueryBinding>();

    private structureVersion = 0;

    private stableDepth = 0;

    private readonly stableTypes = new Map<string, Store>();

    private readonly inverse = new Map<symbol, Map<number, Set<number>>>();

    private relationScans?: WeakMap<RelationScanCursor, RelationScanPosition>;

    private readonly resources = new Map<symbol, ResourceEntry>();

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
            descriptors: Array.from(this.stores.values(), (store) => {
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

        for (const e of this.entities) {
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
                cursor.offset > this.entities.length)
        ) {
            throw new RangeError('Invalid or stale entity scan cursor');
        }

        let offset = cursor?.offset ?? 0;
        let visited = 0;
        const entities: Entity[] = [];

        while (
            offset < this.entities.length &&
            visited < maxVisited &&
            entities.length < limit
        ) {
            const entity = this.entities[offset++];

            visited++;

            if (entity) {
                entities.push(entity);
            }
        }

        const complete = offset === this.entities.length;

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

        const id = this.free.pop() ?? this.generations.length;

        if (this.generations[id] === undefined) {
            this.generations[id] = 0;
        }

        const entity = new Entity(this, id, this.generations[id]!, this.epoch);

        this.entities[id] = entity;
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
        this.assertMutable();

        if (!Number.isSafeInteger(count) || count < 0) {
            throw new RangeError('Invalid entity count');
        }

        const created: Entity[] = [];

        try {
            for (let i = 0; i < count; i++) {
                const entity = this.newEntity();

                created.push(entity);

                if (initialize) {
                    this.invoke(() => {
                        return initialize(entity, i);
                    });
                }
            }
        } catch (error) {
            try {
                this.destroyEntities(created);
            } catch (cleanup) {
                throw new AggregateError([error, cleanup], 'NewEntities rollback failed');
            }

            throw error;
        }

        return created;
    }

    /** Независимый массив wrappers; ID не заменяет проверку lifetime. */
    getEntities(): readonly Entity[] {
        this.assertOpen();

        return this.entities.filter((entity): entity is Entity => {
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
        this.assertMutable();

        const entities = new Set<Entity>();

        for (const value of values) {
            const entity = this.entityRef(value, true);

            if (entity) {
                entities.add(entity);
            }
        }

        const errors: unknown[] = [];

        for (const entity of entities) {
            if (entity.isAlive) {
                try {
                    entity.destroy();
                } catch (error) {
                    errors.push(error);
                }
            }
        }

        if (errors.length) {
            throw new AggregateError(errors, 'Batch entity cleanup failed');
        }

        return [...entities].filter((entity) => {
            return !entity.isAlive;
        }).length;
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
            this.generations[gid.id] === gid.generation &&
            this.entities[gid.id] !== undefined
        );
    }

    resolve(gid: EntityGID): Entity | undefined {
        return this.isAlive(gid) ? this.entities[gid.id] : undefined;
    }

    isEntityAlive(entity: Entity): boolean {
        return (
            !this.disposed &&
            entity.belongsTo(this) &&
            entity.epoch === this.epoch &&
            this.entities[entity.id] === entity &&
            this.generations[entity.id] === entity.generation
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

        this.entities[id] = undefined;
        this.generations[id] = this.generations[id]! + 1;
        this.changedStructure();

        const errors: unknown[] = [];

        for (const store of this.stores.values()) {
            try {
                this.deleteStore(id, store);
            } catch (e) {
                errors.push(e);
            }
        }

        for (const store of this.stores.values()) {
            if (store.def.kind !== 'relation') {
                continue;
            }

            const def = store.def as RelationDef;
            const reverse = this.inverse.get(store.def.key);

            for (const source of [...(reverse?.get(id) ?? [])]) {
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
                        const e = this.entities[source];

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

        if (this.generations[id]! < MAX_GENERATION) {
            this.free.push(id);
        }

        if (errors.length) {
            throw new AggregateError(errors, 'Entity cleanup failed');
        }
    }

    /** Типизированные closures стирают T только на границе heterogeneous store. */
    registerValue<T extends object>(def: ComponentDef<T> | MultiDef<T>): void {
        this.assertMutable();

        if (this.stores.has(def.key)) {
            return;
        }

        const numeric =
            def.kind === 'component' && def.numeric
                ? new NumericSlots(def.numeric)
                : undefined;
        const values: ValueSlots = numeric
            ? {
                  has: (id) => {
                      return numeric.has(id);
                  },
                  get: (id) => {
                      return numeric.get(id);
                  },
                  set: (id, value) => {
                      return numeric.set(id, value as NumericRecord<NumericSchema>);
                  },
                  delete: (id) => {
                      return numeric.delete(id);
                  },
                  keys: () => {
                      return numeric.keys();
                  },
                  clear: () => {
                      return numeric.release();
                  },
              }
            : new IdStore();
        const copy = (value: T): T => {
            return def.clone
                ? this.invoke(() => {
                      return def.clone!(value);
                  })
                : { ...value };
        };
        let schema: FlatSchema | undefined;
        const observe = (value: unknown): void => {
            if (!def.codec && schema === undefined) {
                try {
                    schema = schemaOf(value);
                } catch {
                    /* Сложным данным codec понадобится только при save/load. */
                }
            }
        };

        this.register({
            def,
            bits: new Uint32Array(1),
            values,
            index: this.stores.size,
            deletePayload: def.onDelete !== undefined,
            ...(numeric ? { numeric } : {}),
            create: () => {
                return this.invoke(def.create);
            },
            copy: (value) => {
                return copy(value as T);
            },
            observe,
            add: (value) => {
                observe(value);

                try {
                    if (def.onAdd) {
                        this.invoke(() => {
                            return def.onAdd!(value as T);
                        });
                    }
                } catch (error) {
                    try {
                        this.invoke(() => {
                            return def.onDelete?.(value as T);
                        });
                    } catch (cleanup) {
                        throw new AggregateError(
                            [error, cleanup],
                            'Component OnAdd rollback failed',
                        );
                    }

                    throw error;
                }
            },
            remove: (value) => {
                if (def.onDelete) {
                    this.invoke(() => {
                        return def.onDelete!(value as T);
                    });
                }
            },
            write: (value, ctx) => {
                if (def.codec) {
                    return this.invoke(() => {
                        return def.codec!.write(value as T, ctx);
                    });
                }

                observe(value);

                if (!schema) {
                    throw new Error('Complex component requires explicit codec');
                }

                return checkFlat(value, schema);
            },
            read: (value, ctx) => {
                const result = def.codec
                    ? this.invoke(() => {
                          return def.codec!.read(value, ctx);
                      })
                    : schema
                      ? checkFlat(value, schema)
                      : undefined;

                if (result === undefined) {
                    throw new Error(
                        'Fresh world load requires explicit FlatCodec or custom codec',
                    );
                }

                numeric?.validate(result as NumericRecord<NumericSchema>);

                return result;
            },
        });
    }

    registerSimple(def: TagDef | RelationDef): void {
        this.assertMutable();

        if (this.stores.has(def.key)) {
            return;
        }

        this.register({
            def,
            bits: new Uint32Array(1),
            values: new IdStore(),
            index: this.stores.size,
            deletePayload: false,
            create: () => {
                return true;
            },
            copy: (v) => {
                return v;
            },
            add: () => {
                // Дополнительных действий не требуется.
            },
            remove: () => {
                // Дополнительных действий не требуется.
            },
            observe: () => {
                // Дополнительных действий не требуется.
            },
            write: (v) => {
                return v;
            },
            read: (v) => {
                return v;
            },
        });
    }

    private register(store: Store): void {
        const id = store.def.stableId;

        if (id !== undefined) {
            if (!id || this.stableTypes.has(id)) {
                throw new Error('Duplicate/empty stable descriptor ID');
            }

            this.stableTypes.set(id, store);
        }

        this.stores.set(store.def.key, store);

        const runtimeId = store.def.runtimeId;

        if (runtimeId !== undefined && this.runtimeStores[runtimeId] === undefined) {
            this.runtimeStores[runtimeId] = store;
        }
    }

    private store(def: EntityTypeDef): Store {
        const fast =
            def.runtimeId === undefined ? undefined : this.runtimeStores[def.runtimeId];

        if (fast?.def === def) {
            return fast;
        }

        const store = this.stores.get(def.key);

        if (!store || store.def !== def) {
            throw new Error('Type not registered');
        }

        return store;
    }

    private presence(store: Store, id: number, present: boolean): void {
        const index = id >>> 5;

        if (index >= store.bits.length) {
            const bits = new Uint32Array(Math.max(index + 1, store.bits.length * 2));

            bits.set(store.bits);
            store.bits = bits;
        }

        const bit = 1 << (id & 31);
        const previous = store.bits[index]!;
        const next = present ? previous | bit : previous & ~bit;

        store.bits[index] = next;

        if (previous !== next) {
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
        store.numeric?.validate(value as NumericRecord<NumericSchema>);
        store.add(value);

        try {
            store.values.set(id, value);
        } catch (error) {
            try {
                store.remove(value);
            } catch (cleanup) {
                throw new AggregateError(
                    [error, cleanup],
                    'Component storage rollback failed',
                );
            }

            throw error;
        }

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
        this.assertMutable();
        this.assertEntity(entity);

        const prepared: { store: Store; value: unknown }[] = [];

        this.stableDepth++;

        try {
            for (const [def, value] of entries) {
                if (def.kind !== 'component') {
                    throw new TypeError('SetMany requires component descriptors');
                }

                const store = this.store(def);
                const copy = store.copy(value);

                store.numeric?.validate(copy as NumericRecord<NumericSchema>);
                prepared.push({ store, value: copy });
            }
        } finally {
            this.stableDepth--;
        }

        for (const { store, value } of prepared) {
            this.assertEntity(entity);
            this.deleteStore(entity.id, store);
            this.install(entity.id, store, value);
        }
    }

    addMany(entity: Entity, defs: readonly ComponentToken[]): void {
        this.assertMutable();
        this.assertEntity(entity);

        const stores = defs.map((def) => {
            const store = this.store(def);

            if (store.def.kind !== 'component') {
                throw new TypeError('AddMany requires components');
            }

            return store;
        });

        for (const store of stores) {
            this.ensure(entity, store.def as ComponentDef<object>);
        }
    }

    deleteMany(entity: Entity, defs: readonly EntityTypeDef[]): number {
        this.assertMutable();
        this.assertEntity(entity);

        const stores = new Set(
            defs.map((def) => {
                return this.store(def);
            }),
        );
        const errors: unknown[] = [];
        let count = 0;

        for (const store of stores) {
            this.assertEntity(entity);

            if (store.values.has(entity.id)) {
                count++;

                try {
                    this.deleteStore(entity.id, store);
                } catch (error) {
                    errors.push(error);
                }
            }
        }

        if (errors.length) {
            throw new AggregateError(errors, 'DeleteMany cleanup failed');
        }

        return count;
    }

    /** Copies владеют только логическими данными; clone hooks исполняются без structural mutations. */
    private copyData(
        source: Entity,
        types: readonly EntityTypeDef[],
    ): { store: Store; value: unknown }[] {
        this.assertEntity(source);

        const stores = types.length
            ? [
                  ...new Set(
                      types.map((def) => {
                          return this.store(def);
                      }),
                  ),
              ]
            : [...this.stores.values()];
        const result: { store: Store; value: unknown }[] = [];

        this.stableDepth++;

        try {
            for (const store of stores) {
                if (store.values.has(source.id)) {
                    const original = store.numeric
                        ? store.numeric.snapshot(source.id)
                        : store.values.get(source.id);
                    const value =
                        store.def.kind === 'component'
                            ? store.copy(original)
                            : store.def.kind === 'multi'
                              ? (original as MultiValue<object>).values()
                                    .map((item) => {
                                        return store.copy(item);
                                    })
                              : store.def.kind === 'relation'
                                ? [...(original as EntityGID[])]
                                : true;

                    store.numeric?.validate(value as NumericRecord<NumericSchema>);
                    result.push({ store, value });
                }
            }
        } finally {
            this.stableDepth--;
        }

        return result;
    }

    private applyCopy(
        target: Entity,
        values: readonly { store: Store; value: unknown }[],
    ): void {
        for (const { store, value } of values) {
            this.assertEntity(target);
            this.deleteStore(target.id, store);

            if (store.def.kind === 'multi') {
                const multi = this.multi(target, store.def as MultiDef<object>);

                for (const item of value as object[]) {
                    multi.addPrepared(item);
                }
            } else {
                if (
                    store.def.kind === 'relation' &&
                    (value as EntityGID[]).some((gid) => {
                        return !this.isAlive(gid);
                    })
                ) {
                    throw new Error('Stale copied relation target');
                }

                this.install(target.id, store, value);

                if (store.def.kind === 'relation') {
                    this.addInverse(store, target.id, value as EntityGID[]);
                }
            }
        }
    }

    /** Копирует имеющиеся типы, сохраняя дополнительные компоненты target и outgoing link targets. */
    copy(
        sourceRef: EntityRef,
        targetRef: EntityRef,
        ...types: readonly EntityTypeDef[]
    ): Entity {
        this.assertMutable();

        const source = this.entityRef(sourceRef)!;
        const target = this.entityRef(targetRef)!;

        for (const type of types) {
            this.store(type);
        }

        if (source === target) {
            return target;
        }

        this.applyCopy(target, this.copyData(source, types));

        return target;
    }

    /** Clone при неудаче освобождает новую entity; это не глубокое клонирование графа. */
    clone(sourceRef: EntityRef, ...types: readonly EntityTypeDef[]): Entity {
        this.assertMutable();

        const source = this.entityRef(sourceRef)!;
        const data = this.copyData(source, types);
        const target = this.newEntity();

        try {
            this.applyCopy(target, data);
        } catch (error) {
            try {
                target.destroy();
            } catch (cleanup) {
                throw new AggregateError([error, cleanup], 'Clone rollback failed');
            }

            throw error;
        }

        return target;
    }

    cloneEntities(
        values: Iterable<EntityRef>,
        ...types: readonly EntityTypeDef[]
    ): readonly Entity[] {
        this.assertMutable();

        const sources = [
            ...new Set(
                [...values].map((value) => {
                    return this.entityRef(value)!;
                }),
            ),
        ];
        const created: Entity[] = [];

        for (const type of types) {
            this.store(type);
        }

        try {
            for (const source of sources) {
                created.push(this.clone(source, ...types));
            }
        } catch (error) {
            try {
                this.destroyEntities(created);
            } catch (cleanup) {
                throw new AggregateError(
                    [error, cleanup],
                    'CloneEntities rollback failed',
                );
            }

            throw error;
        }

        return created;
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
        this.assertMutable();
        this.assertEntity(entity);

        const gid = target instanceof Entity ? target.gid : target;

        if (!this.isAlive(gid)) {
            throw new Error('Stale or foreign relation target');
        }

        const store = this.store(def);
        const links = (store.values.get(entity.id) as EntityGID[] | undefined) ?? [];

        if (
            (def.many &&
                links.some((g) => {
                    return g.id === gid.id && g.generation === gid.generation;
                })) ||
            (!def.many &&
                links.length === 1 &&
                links[0]!.id === gid.id &&
                links[0]!.generation === gid.generation)
        ) {
            return;
        }

        this.changedStructure();
        this.removeInverse(store, entity.id, links);

        if (!def.many) {
            links.length = 0;
        }

        if (
            !links.some((g) => {
                return g.id === gid.id && g.generation === gid.generation;
            })
        ) {
            links.push(gid);
        }

        store.values.set(entity.id, links);
        this.addInverse(store, entity.id, links);
        this.presence(store, entity.id, true);
    }

    targets(id: number, def: RelationDef): readonly EntityGID[] {
        return [...((this.store(def).values.get(id) as EntityGID[] | undefined) ?? [])];
    }

    /** Читает ограниченную страницу связей без копирования всей смежности. */
    scanRelations(
        def: RelationDef,
        target: Entity | EntityGID,
        options: RelationScanOptions = {},
    ): RelationScanResult {
        this.assertOpen();
        const {
            direction = 'outgoing',
            cursor,
            limit = 100,
            maxVisited = 1000,
        } = options;

        if (direction !== 'outgoing' && direction !== 'incoming') {
            throw new RangeError('Invalid relation scan direction');
        }

        if (
            !Number.isSafeInteger(limit) ||
            limit < 1 ||
            !Number.isSafeInteger(maxVisited) ||
            maxVisited < 1
        ) {
            throw new RangeError('Relation scan limits must be positive safe integers');
        }

        if (def.kind !== 'relation') {
            throw new TypeError('Expected a relation descriptor');
        }

        const store = this.store(def);
        const entity = this.entityRef(target)!;
        const version = this.structureVersion;
        let position: RelationScanPosition;

        if (cursor !== undefined) {
            const previous = this.relationScans?.get(cursor);

            if (
                !previous ||
                previous.definition !== def ||
                previous.entity !== entity ||
                previous.direction !== direction ||
                previous.version !== version
            ) {
                throw new RangeError('Invalid, consumed or stale relation scan cursor');
            }

            this.relationScans!.delete(cursor);
            position = previous;
        } else {
            const incoming = this.inverse.get(def.key);
            const links: readonly EntityGID[] | ReadonlySet<number> | undefined =
                direction === 'outgoing'
                    ? (store.values.get(entity.id) as EntityGID[] | undefined)
                    : incoming?.get(entity.id);
            const remaining =
                links === undefined ? 0 : 'size' in links ? links.size : links.length;

            if (!links || remaining === 0) {
                return {
                    targets: [],
                    nextCursor: null,
                    visited: 0,
                    structuralVersion: version,
                    complete: true,
                };
            }

            position = {
                definition: def,
                entity,
                direction,
                version,
                iterator: links.values(),
                remaining,
            };
        }

        const targets: EntityGID[] = [];
        let visited = 0;

        while (position.remaining > 0 && visited < maxVisited && targets.length < limit) {
            const item = position.iterator.next();

            if (item.done) {
                position.remaining = 0;
                break;
            }

            position.remaining--;
            visited++;

            if (typeof item.value === 'number') {
                const source = this.entities[item.value];

                if (source) {
                    targets.push(source.gid);
                }
            } else if (this.isAlive(item.value)) {
                targets.push(item.value);
            }
        }

        const complete = position.remaining === 0;
        let nextCursor: RelationScanCursor | null = null;

        if (!complete) {
            nextCursor = Object.freeze({}) as RelationScanCursor;
            (this.relationScans ??= new WeakMap()).set(nextCursor, position);
        }

        return { targets, nextCursor, visited, structuralVersion: version, complete };
    }

    unlink(id: number, def: RelationDef, target?: Entity | EntityGID): boolean {
        this.assertMutable();

        const store = this.store(def);

        if (!target) {
            return this.deleteStore(id, store);
        }

        const gid = target instanceof Entity ? target.gid : target;

        if (gid.world !== this.identity || gid.epoch !== this.epoch) {
            throw new Error('Foreign/stale relation target');
        }

        const links = (store.values.get(id) as EntityGID[] | undefined) ?? [];
        const next = links.filter((g) => {
            return g.id !== gid.id || g.generation !== gid.generation;
        });

        if (next.length === links.length) {
            return false;
        }

        this.changedStructure();
        this.removeInverse(store, id, links);

        if (next.length) {
            store.values.set(id, next);
            this.addInverse(store, id, next);
        } else {
            this.deleteStore(id, store);
        }

        return true;
    }

    sources(def: RelationDef, target: Entity | EntityGID): readonly Entity[] {
        const gid = target instanceof Entity ? target.gid : target;

        if (!this.isAlive(gid)) {
            throw new Error('Stale/foreign target');
        }

        const result: Entity[] = [];

        this.store(def);

        const reverse = this.inverse.get(def.key);

        for (const source of reverse?.get(gid.id) ?? []) {
            const e = this.entities[source];

            if (e) {
                result.push(e);
            }
        }

        return result;
    }

    private graphOptions(options: TraverseOptions): {
        maxDepth: number;
        includeStart: boolean;
        direction: 'outgoing' | 'incoming';
    } {
        const maxDepth = options.maxDepth ?? Infinity;
        const direction = options.direction ?? 'outgoing';

        if (
            options.maxDepth !== undefined &&
            (!Number.isSafeInteger(maxDepth) || maxDepth < 0)
        ) {
            throw new RangeError('Invalid graph maxDepth');
        }

        if (
            options.includeStart !== undefined &&
            typeof options.includeStart !== 'boolean'
        ) {
            throw new TypeError('Invalid includeStart');
        }

        if (direction !== 'outgoing' && direction !== 'incoming') {
            throw new TypeError('Invalid graph direction');
        }

        return { maxDepth, includeStart: options.includeStart ?? false, direction };
    }

    private neighbors(
        def: RelationDef,
        entity: Entity,
        direction: 'outgoing' | 'incoming',
    ): Entity[] {
        const store = this.store(def);

        if (def.kind !== 'relation') {
            throw new TypeError('Graph requires a relation descriptor');
        }

        if (direction === 'incoming') {
            const reverse = this.inverse.get(def.key);

            return [...(reverse?.get(entity.id) ?? [])].flatMap((id) => {
                return this.entities[id] ? [this.entities[id]!] : [];
            });
        }

        return ((store.values.get(entity.id) as EntityGID[] | undefined) ?? []).flatMap(
            (gid) => {
                const value = this.resolve(gid);

                return value ? [value] : [];
            },
        );
    }

    private walk(
        def: RelationDef,
        start: Entity,
        direction: 'outgoing' | 'incoming',
        maxDepth: number,
        includeStart: boolean,
        cycleRoot: boolean,
    ): Entity[] {
        if (def.kind !== 'relation') {
            throw new TypeError('Graph requires a relation descriptor');
        }

        this.store(def);

        const visited = new Set([start.id]);
        const result: Entity[] = includeStart ? [start] : [];
        let hasRoot = includeStart;
        const queue: { entity: Entity; depth: number }[] = [{ entity: start, depth: 0 }];

        for (let cursor = 0; cursor < queue.length; cursor++) {
            const current = queue[cursor]!;

            if (current.depth >= maxDepth) {
                continue;
            }

            for (const next of this.neighbors(def, current.entity, direction)) {
                if (next === start && cycleRoot && !hasRoot) {
                    result.push(start);
                    hasRoot = true;
                }

                if (visited.has(next.id)) {
                    continue;
                }

                visited.add(next.id);
                result.push(next);
                queue.push({ entity: next, depth: current.depth + 1 });
            }
        }

        return result;
    }

    /** BFS без рекурсии, дублей и повторного входа в стартовый узел через цикл. */
    traverse(
        def: RelationDef,
        startRef: EntityRef,
        options: TraverseOptions = {},
    ): readonly Entity[] {
        this.assertOpen();

        const start = this.entityRef(startRef)!;
        const config = this.graphOptions(options);

        return this.walk(
            def,
            start,
            config.direction,
            config.maxDepth,
            config.includeStart,
            false,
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
        const config = this.graphOptions(options);

        if (def.kind !== 'relation') {
            throw new TypeError('Graph requires a relation descriptor');
        }

        this.store(def);

        if (start === target && config.includeStart) {
            return [start];
        }

        const parents = new Map<Entity, Entity | undefined>([[start, undefined]]);
        const queue = [{ entity: start, depth: 0 }];

        for (let cursor = 0; cursor < queue.length; cursor++) {
            const current = queue[cursor]!;

            if (current.depth >= config.maxDepth) {
                continue;
            }

            for (const next of this.neighbors(def, current.entity, config.direction)) {
                if (next === target) {
                    const path: Entity[] = [current.entity];

                    while (parents.get(path[path.length - 1]!)) {
                        path.push(parents.get(path[path.length - 1]!)!);
                    }

                    path.reverse();
                    path.push(next);

                    return path;
                }

                if (!parents.has(next)) {
                    parents.set(next, current.entity);
                    queue.push({ entity: next, depth: current.depth + 1 });
                }
            }
        }

        return [];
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
        let index = this.inverse.get(store.def.key);

        if (!index) {
            index = new Map();
            this.inverse.set(store.def.key, index);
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

    private removeInverse(
        store: Store,
        source: number,
        targets: readonly EntityGID[],
    ): void {
        const index = this.inverse.get(store.def.key);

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
            this.inverse.delete(store.def.key);
        }
    }

    /** Компилирует bitmap-expression; graph masks переиспользуются до structural mutation. */
    private compileFilter(filter: QueryFilter): BoundFilter {
        const bound = (key: string, word: (index: number) => number): BoundFilter => {
            return {
                key,
                word,
                test: (entity) => {
                    return (word(entity.id >>> 5) & (1 << (entity.id & 31))) !== 0;
                },
            };
        };

        if (filter.mode === 'all' || filter.mode === 'none' || filter.mode === 'any') {
            const stores = filter.types.map((def) => {
                return this.store(def);
            });
            const mode = filter.mode;

            return bound(
                `${mode}[${stores
                    .map((store) => {
                        return store.index;
                    })
                    .join(',')}]`,
                (index) => {
                    let bits = mode === 'any' ? 0 : -1;

                    for (const store of stores) {
                        const value = store.bits[index] ?? 0;

                        if (mode === 'any') {
                            bits |= value;
                        } else {
                            bits &= mode === 'none' ? ~value : value;
                        }
                    }

                    return bits;
                },
            );
        }

        if (filter.mode === 'and' || filter.mode === 'or') {
            const children = filter.filters.map((child) => {
                return this.compileFilter(child);
            });
            const mode = filter.mode;

            return bound(
                `${mode}(${children
                    .map((child) => {
                        return child.key;
                    })
                    .join(';')})`,
                (index) => {
                    let bits = mode === 'and' ? -1 : 0;

                    for (const child of children) {
                        if (mode === 'and') {
                            bits &= child.word(index);
                        } else {
                            bits |= child.word(index);
                        }
                    }

                    return bits;
                },
            );
        }

        if (filter.mode === 'not') {
            const child = this.compileFilter(filter.filter);

            return bound(`not(${child.key})`, (index) => {
                return ~child.word(index);
            });
        }

        if (!('relation' in filter) || filter.relation.kind !== 'relation') {
            throw new TypeError('Invalid query filter');
        }

        const relation = filter.relation;
        const store = this.store(relation);

        if (filter.mode === 'with-target' || filter.mode === 'with-source') {
            const children = filter.filters.map((child) => {
                return this.compileFilter(child);
            });
            const direction = filter.mode === 'with-target' ? 'outgoing' : 'incoming';

            return bound(
                `${filter.mode}:${store.index}(${children
                    .map((child) => {
                        return child.key;
                    })
                    .join(';')})`,
                (index) => {
                    let bits = 0;

                    for (let bit = 0; bit < 32; bit++) {
                        const entity = this.entities[index * 32 + bit];

                        if (
                            entity &&
                            this.neighbors(relation, entity, direction)
                                .some((next) => {
                                    return children.every((child) => {
                                        return child.test(next);
                                    });
                                })
                        ) {
                            bits |= 1 << bit;
                        }
                    }

                    return bits;
                },
            );
        }

        if (!('target' in filter)) {
            throw new TypeError('Invalid relation filter');
        }

        const gid = filter.target instanceof Entity ? filter.target.gid : filter.target;

        if (gid.world !== this.identity) {
            throw new Error('Foreign graph query endpoint');
        }

        const direct = filter.mode === 'related-to' || filter.mode === 'related-from';
        const config = this.graphOptions(filter.options);
        const maxDepth = direct ? 1 : config.maxDepth;
        const direction =
            filter.mode === 'related-to' || filter.mode === 'reachable-to'
                ? 'incoming'
                : 'outgoing';
        let version = -1;
        let bits = new Uint32Array(0);
        const refresh = (): void => {
            if (version === this.structureVersion) {
                return;
            }

            bits = new Uint32Array(Math.ceil(this.entities.length / 32));

            const root = this.resolve(gid);

            if (root) {
                for (const entity of this.walk(
                    relation,
                    root,
                    direction,
                    maxDepth,
                    !direct && config.includeStart,
                    true,
                )) {
                    bits[entity.id >>> 5]! |= 1 << (entity.id & 31);
                }
            }

            version = this.structureVersion;
        };

        return bound(
            `${filter.mode}:${store.index}:${gid.epoch}:${gid.id}:${gid.generation}:${maxDepth}:${!direct && config.includeStart}`,
            (index) => {
                refresh();

                return bits[index] ?? 0;
            },
        );
    }

    query<const F extends readonly QueryFilter[]>(
        ...filters: F
    ): Query<SelectedComponents<F>> {
        this.assertOpen();

        const simple = filters.every((filter) => {
            return filter.mode === 'all' || filter.mode === 'none';
        });

        if (!simple) {
            const expression = this.compileFilter({ mode: 'and', filters });
            const existing = this.queryBindings.get(expression.key);

            if (existing?.query) {
                return existing.query as unknown as Query<SelectedComponents<F>>;
            }

            const components: Store[] = [];
            const collect = (filter: QueryFilter): void => {
                if (filter.mode === 'all') {
                    for (const def of filter.types) {
                        if (def.kind === 'component') {
                            components.push(this.store(def));
                        }
                    }
                } else if (filter.mode === 'and') {
                    for (const child of filter.filters) {
                        collect(child);
                    }
                }
            };

            for (const filter of filters) {
                collect(filter);
            }

            const binding: QueryBinding = {
                required: [],
                excluded: [],
                components,
                expression,
            };
            const query = new Query<SelectedComponents<F>>(this, binding);

            binding.query = query as unknown as Query;
            this.queryBindings.set(expression.key, binding);

            return query;
        }

        const flatFilters = filters as readonly PresenceFilter[];
        const parts: string[] = [];

        for (const filter of flatFilters) {
            parts.push(filter.mode);

            for (const def of filter.types) {
                parts.push(String(this.store(def).index));
            }

            parts.push(';');
        }

        // Shared binding исключает удержание каждой временной Query, создаваемой пользователем в Update.
        const key = parts.join(':');
        let binding = this.queryBindings.get(key);

        if (binding?.query) {
            return binding.query as unknown as Query<SelectedComponents<F>>;
        }

        const required: Store[] = [];
        const excluded: Store[] = [];
        const components: Store[] = [];

        for (const filter of flatFilters) {
            for (const def of filter.types) {
                const store = this.store(def);

                if (filter.mode === 'all') {
                    required.push(store);

                    if (def.kind === 'component') {
                        components.push(store);
                    }
                } else {
                    excluded.push(store);
                }
            }
        }

        binding = { required, excluded, components };

        const query = new Query<SelectedComponents<F>>(this, binding);

        binding.query = query as unknown as Query;
        this.queryBindings.set(key, binding);

        return query;
    }

    /** Snapshot заменяется целиком: nested SAMEQUERY не меняет snapshot внешнего прохода. */
    private queryCache(binding: QueryBinding): QueryCache {
        if (binding.cache?.version === this.structureVersion) {
            return binding.cache;
        }

        const entities: Entity[] = [];
        const ids: number[] = [];
        const required = binding.required;
        const excluded = binding.excluded;
        const words = Math.ceil(this.entities.length / 32);

        for (let word = 0; word < words; word++) {
            let bits = binding.expression ? binding.expression.word(word) : 0xffffffff;

            for (let j = 0; j < required.length; j++) {
                bits &= required[j]!.bits[word] ?? 0;
            }

            for (let j = 0; j < excluded.length; j++) {
                bits &= ~(excluded[j]!.bits[word] ?? 0);
            }

            while (bits !== 0) {
                const bit = 31 - Math.clz32(bits & -bits);
                const id = word * 32 + bit;
                const entity = this.entities[id];

                if (entity) {
                    entities.push(entity);
                    ids.push(id);
                }

                bits &= bits - 1;
            }
        }

        const cache: QueryCache = {
            version: this.structureVersion,
            entities,
            ids: Uint32Array.from(ids),
        };

        binding.cache = cache;
        this.cachedBindings.add(binding);

        return cache;
    }

    private matches(binding: QueryBinding, entity: Entity): boolean {
        if (!this.isEntityAlive(entity)) {
            return false;
        }

        if (binding.expression) {
            return binding.expression.test(entity);
        }

        const word = entity.id >>> 5;
        const bit = 1 << (entity.id & 31);

        for (let i = 0; i < binding.required.length; i++) {
            if (((binding.required[i]!.bits[word] ?? 0) & bit) === 0) {
                return false;
            }
        }

        for (let i = 0; i < binding.excluded.length; i++) {
            if (((binding.excluded[i]!.bits[word] ?? 0) & bit) !== 0) {
                return false;
            }
        }

        return true;
    }

    /** @internal Один version check сохраняет mutation contract без повторных bitmap scans. */
    runEntityComponents(
        binding: QueryBinding,
        callback: (entity: Entity, ...values: unknown[]) => void,
        stable: boolean,
        predicate?: EntityPredicate,
    ): void {
        const stores = binding.components;

        this.runQuery(
            binding,
            (entity: Entity) => {
                if (stores.length === 0) {
                    callback(entity);
                } else if (stores.length === 1) {
                    callback(entity, stores[0]!.values.get(entity.id));
                } else if (stores.length === 2) {
                    callback(
                        entity,
                        stores[0]!.values.get(entity.id),
                        stores[1]!.values.get(entity.id),
                    );
                } else if (stores.length === 3) {
                    callback(
                        entity,
                        stores[0]!.values.get(entity.id),
                        stores[1]!.values.get(entity.id),
                        stores[2]!.values.get(entity.id),
                    );
                } else {
                    callback(
                        entity,
                        ...stores.map((store) => {
                            return store.values.get(entity.id);
                        }),
                    );
                }
            },
            false,
            stable,
            predicate,
        );
    }

    /** @internal Между next нет блокировок: Reset/Load инвалидирует начатый iterator. */
    *iterateQuery(
        binding: QueryBinding,
        predicate?: EntityPredicate,
    ): IterableIterator<Entity, undefined, unknown> {
        this.assertRunning();

        const entries = this.queryCache(binding).entities;
        const epoch = this.epoch;

        for (const entity of entries) {
            this.assertRunning();

            if (this.epoch !== epoch) {
                throw new Error('Iterator invalidated by world reset/load');
            }

            if (!this.matches(binding, entity)) {
                continue;
            }

            if (predicate && !this.testPredicate(predicate, entity)) {
                continue;
            }

            yield entity;

            this.assertRunning();

            if (this.epoch !== epoch) {
                throw new Error('Iterator invalidated by world reset/load');
            }
        }
    }

    /** @internal Один version check сохраняет mutation contract без повторных bitmap scans. */
    runQuery(
        binding: QueryBinding,
        callback: ((entity: Entity) => void) | ((...values: unknown[]) => void),
        dataMode: boolean,
        stable: boolean,
        predicate?: EntityPredicate,
    ): void {
        this.assertRunning();

        if (predicate) {
            this.runQuery(
                binding,
                (entity: Entity) => {
                    if (
                        !this.testPredicate(predicate, entity) ||
                        !this.matches(binding, entity)
                    ) {
                        return;
                    }

                    if (dataMode) {
                        (callback as (...values: unknown[]) => void)(
                            ...binding.components.map((store) => {
                                return store.values.get(entity.id);
                            }),
                        );
                    } else {
                        (callback as (entity: Entity) => void)(entity);
                    }
                },
                false,
                stable,
            );

            return;
        }

        const cache = this.queryCache(binding);
        const entries = cache.entities;
        const version = cache.version;
        let data = cache.data;

        if (dataMode && !data) {
            data = binding.components.map((store) => {
                return entries.map((entity) => {
                    return store.values.get(entity.id);
                });
            });
            cache.data = data;
        }

        this.queryDepth++;

        if (stable) {
            this.stableDepth++;
        }

        try {
            if (!dataMode) {
                const visit = callback as (entity: Entity) => void;

                for (let i = 0; i < entries.length; i++) {
                    const entity = entries[i]!;

                    if (
                        version === this.structureVersion ||
                        this.matches(binding, entity)
                    ) {
                        visit(entity);
                    }
                }

                return;
            }

            const visit = callback as (...values: unknown[]) => void;
            const stores = binding.components;
            const arity = stores.length;
            const a = data![0];
            const b = data![1];
            const c = data![2];

            if (stable) {
                if (arity === 1) {
                    for (let i = 0; i < entries.length; i++) {
                        visit(a![i]);
                    }
                } else if (arity === 2) {
                    for (let i = 0; i < entries.length; i++) {
                        visit(a![i], b![i]);
                    }
                } else if (arity === 3) {
                    for (let i = 0; i < entries.length; i++) {
                        visit(a![i], b![i], c![i]);
                    }
                } else if (arity === 0) {
                    for (let i = 0; i < entries.length; i++) {
                        visit();
                    }
                } else {
                    const values = new Array<unknown>(arity);

                    for (let i = 0; i < entries.length; i++) {
                        for (let j = 0; j < arity; j++) {
                            values[j] = data![j]![i];
                        }

                        visit(...values);
                    }
                }

                return;
            }

            const scratch: unknown[] = arity > 3 ? new Array(arity) : [];

            for (let i = 0; i < entries.length; i++) {
                const entity = entries[i]!;
                const unchanged = version === this.structureVersion;

                if (!unchanged && !this.matches(binding, entity)) {
                    continue;
                }

                if (arity === 1) {
                    visit(unchanged ? a![i] : stores[0]!.values.get(entity.id));
                } else if (arity === 2) {
                    visit(
                        unchanged ? a![i] : stores[0]!.values.get(entity.id),
                        unchanged ? b![i] : stores[1]!.values.get(entity.id),
                    );
                } else if (arity === 3) {
                    visit(
                        unchanged ? a![i] : stores[0]!.values.get(entity.id),
                        unchanged ? b![i] : stores[1]!.values.get(entity.id),
                        unchanged ? c![i] : stores[2]!.values.get(entity.id),
                    );
                } else if (arity === 0) {
                    visit();
                } else {
                    for (let j = 0; j < arity; j++) {
                        scratch[j] = unchanged
                            ? data![j]![i]
                            : stores[j]!.values.get(entity.id);
                    }

                    visit(...scratch);
                }
            }
        } finally {
            if (stable) {
                this.stableDepth--;
            }

            this.queryDepth--;
        }
    }

    /** @internal Column mode не создаёт numeric Ref-views и блокирует структурные операции. */
    runColumns(
        binding: QueryBinding,
        callback: (ids: EntityIds, ...columns: unknown[]) => void,
        predicate?: EntityPredicate,
    ): void {
        this.assertRunning();

        if (
            !binding.components.length ||
            binding.components.some((store) => {
                return !store.numeric;
            })
        ) {
            throw new Error('ForColumns requires nonempty numeric component selection');
        }

        const cache = this.queryCache(binding);
        const columns = (cache.columns ??= binding.components.map((store) => {
            // Plain data properties вместо N вызовов getter из numeric.columns в пользовательском loop.
            const source = store.numeric!.columns;
            const snapshot: Record<string, unknown> = {};

            for (const key of Object.keys(source)) {
                Object.defineProperty(snapshot, key, {
                    value: source[key],
                    enumerable: true,
                });
            }

            return Object.freeze(snapshot);
        }));

        this.queryDepth++;
        this.stableDepth++;

        try {
            const ids = predicate
                ? Uint32Array.from(
                      cache.entities
                          .filter((entity) => {
                              return this.testPredicate(predicate, entity);
                          })
                          .map((entity) => {
                              return entity.id;
                          }),
                  )
                : cache.ids;

            callback(ids, ...columns);
        } finally {
            this.stableDepth--;
            this.queryDepth--;
        }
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
        this.assertRunning();

        const cache = this.queryCache(binding);

        if (!predicate) {
            return countOnly
                ? Math.min(cache.entities.length, limit)
                : cache.entities.slice(0, limit);
        }

        const result: Entity[] = [];
        let count = 0;

        for (const entity of cache.entities) {
            if (this.testPredicate(predicate, entity)) {
                count++;

                if (!countOnly) {
                    result.push(entity);
                }

                if (count >= limit) {
                    break;
                }
            }
        }

        return countOnly ? count : result;
    }

    queryContains(
        binding: QueryBinding,
        ref: EntityRef,
        predicate?: EntityPredicate,
    ): boolean {
        this.assertRunning();

        const entity = this.entityRef(ref, true);

        return (
            !!entity &&
            this.matches(binding, entity) &&
            (!predicate || this.testPredicate(predicate, entity))
        );
    }

    applyQuery(
        binding: QueryBinding,
        predicate: EntityPredicate | undefined,
        action: (entity: Entity) => unknown,
        continueCleanup = false,
    ): number {
        this.assertMutable();

        let count = 0;
        const errors: unknown[] = [];

        this.runQuery(
            binding,
            (entity: Entity) => {
                try {
                    action(entity);
                    count++;
                } catch (error) {
                    if (!continueCleanup) {
                        throw error;
                    }

                    errors.push(error);
                }
            },
            false,
            false,
            predicate,
        );

        if (errors.length) {
            throw new AggregateError(errors, 'Query batch cleanup failed');
        }

        return count;
    }

    setResource<T>(def: ResourceDef<T>, value: NoInfer<T>, owned = true): void {
        this.assertOpen();

        if (
            def.stableId !== undefined &&
            (!def.stableId ||
                [...this.resources.values()].some((e) => {
                    return e.def.key !== def.key && e.def.stableId === def.stableId;
                }))
        ) {
            throw new Error('Duplicate/empty resource stable ID');
        }

        const old = this.resources.get(def.key);

        if (old && old.value === value && old.owned === owned) {
            return;
        }

        this.deleteResource(def);

        const entry: ResourceEntry = {
            def,
            value,
            owned,
            remove: () => {
                if (entry.owned) {
                    this.invoke(() => {
                        return def.onDelete?.(entry.value as T);
                    });
                }
            },
            write: (ctx) => {
                return def.codec
                    ? this.invoke(() => {
                          return def.codec!.write(entry.value as T, ctx);
                      })
                    : flat(entry.value, entry.value);
            },
            read: (data, ctx) => {
                return def.codec
                    ? this.invoke(() => {
                          return def.codec!.read(data, ctx);
                      })
                    : flat(data, entry.value);
            },
            replace: (data) => {
                this.resources.delete(def.key);
                entry.remove();
                this.setResource(def, data as T, owned);
            },
        };

        this.resources.set(def.key, entry);

        if (owned) {
            try {
                this.invoke(() => {
                    return def.onAdd?.(value);
                });
            } catch (error) {
                this.resources.delete(def.key);

                try {
                    entry.remove();
                } catch (cleanup) {
                    throw new AggregateError(
                        [error, cleanup],
                        'Resource OnAdd rollback failed',
                    );
                }

                throw error;
            }
        }
    }

    getResource<T>(def: ResourceDef<T>): T {
        this.assertOpen();

        if (!this.resources.has(def.key)) {
            throw new Error('Resource absent');
        }

        return this.resources.get(def.key)!.value as T;
    }

    tryGetResource<T>(def: ResourceDef<T>): T | undefined {
        this.assertOpen();

        return this.resources.get(def.key)?.value as T | undefined;
    }

    deleteResource<T>(def: ResourceDef<T>): boolean {
        const e = this.resources.get(def.key);

        if (!e) {
            return false;
        }

        this.resources.delete(def.key);
        e.remove();

        return true;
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

        const ctx = this.context(
            this.epoch,
            new Map(
                this.entities.flatMap((e) => {
                    return e ? [[e.id, e.gid.generation] as const] : [];
                }),
            ),
        );
        const entities: SavedEntity[] = [];

        for (const e of this.entities) {
            if (e) {
                const values: SavedEntry[] = [];

                for (const store of this.stores.values()) {
                    const type = store.def.stableId;

                    if (!type || !store.values.has(e.id)) {
                        continue;
                    }

                    const value = store.values.get(e.id);
                    const saved =
                        store.def.kind === 'multi'
                            ? (value as MultiValue<object>).values()
                                  .map((v) => {
                                      return store.write(v, ctx);
                                  })
                            : store.def.kind === 'relation'
                              ? (value as EntityGID[]).map((g) => {
                                    return ctx.encodeGid(g);
                                })
                              : store.def.kind === 'tag'
                                ? true
                                : store.write(value, ctx);

                    values.push({ type, value: saved });
                }

                entities.push({ id: e.id, generation: e.gid.generation, values });
            }
        }

        const resources: SavedEntry[] = [];
        const ids = new Set<string>();

        for (const entry of this.resources.values()) {
            if (entry.owned && entry.def.stableId) {
                if (ids.has(entry.def.stableId)) {
                    throw new Error('Duplicate resource stable ID');
                }

                ids.add(entry.def.stableId);
                resources.push({ type: entry.def.stableId, value: entry.write(ctx) });
            }
        }

        const snapshot: Snapshot = {
            version: 1,
            generations: [...this.generations],
            entities,
            state: this.invoke(() => {
                return this.state.save(ctx);
            }),
            resources,
        };

        return JSON.stringify(snapshot);
    }

    /** Валидирует snapshot и codecs до очистки. Ошибки user hooks после очистки оставляют пустой мир. */
    load(json: string, onRestored?: (world: World) => void): void {
        this.assertMutable();
        this.assertSafePoint();

        const raw: unknown = JSON.parse(json);

        if (
            !record(raw) ||
            raw.version !== 1 ||
            !Array.isArray(raw.generations) ||
            !raw.generations.every((g) => {
                return integer(g) && g <= MAX_GENERATION;
            }) ||
            !Array.isArray(raw.entities) ||
            !Array.isArray(raw.resources)
        ) {
            throw new Error('Invalid snapshot envelope');
        }

        const generations: number[] = raw.generations;
        const ids = new Map<number, number>();

        for (const e of raw.entities) {
            if (
                !record(e) ||
                !integer(e.id) ||
                !integer(e.generation) ||
                e.generation >= MAX_GENERATION ||
                e.generation !== generations[e.id] ||
                ids.has(e.id) ||
                !Array.isArray(e.values)
            ) {
                throw new Error('Invalid snapshot entity');
            }

            ids.set(e.id, e.generation);
        }

        const epoch = this.epoch + 1;
        const ctx = this.context(epoch, ids);
        const prepared: { id: number; values: { store: Store; value: unknown }[] }[] = [];

        for (const e of raw.entities as SavedEntity[]) {
            const seen = new Set<string>();
            const values: { store: Store; value: unknown }[] = [];

            for (const entry of e.values) {
                if (
                    !record(entry) ||
                    typeof entry.type !== 'string' ||
                    seen.has(entry.type)
                ) {
                    throw new Error('Invalid/duplicate snapshot component');
                }

                seen.add(entry.type);

                const store = this.stableTypes.get(entry.type);

                if (!store) {
                    throw new Error('Unknown snapshot component');
                }

                let value: unknown;

                if (store.def.kind === 'multi') {
                    if (!Array.isArray(entry.value)) {
                        throw new Error('Invalid Multi snapshot');
                    }

                    value = entry.value.map((v) => {
                        return store.read(v, ctx);
                    });
                } else if (store.def.kind === 'relation') {
                    if (
                        !Array.isArray(entry.value) ||
                        (!(store.def as RelationDef).many && entry.value.length > 1)
                    ) {
                        throw new Error('Invalid relation snapshot');
                    }

                    value = entry.value.map((v) => {
                        return ctx.decodeGid(v);
                    });
                } else if (store.def.kind === 'tag') {
                    if (entry.value !== true) {
                        throw new Error('Invalid tag snapshot');
                    }

                    value = true;
                } else {
                    value = store.read(entry.value, ctx);
                }

                values.push({ store, value });
            }

            prepared.push({ id: e.id, values });
        }

        const applyState = this.invoke(() => {
            return this.state.prepareLoad(raw.state, ctx);
        });
        const resourceUpdates: { entry: ResourceEntry; value: unknown }[] = [];
        const resourceIds = new Set<string>();

        for (const value of raw.resources) {
            if (
                !record(value) ||
                typeof value.type !== 'string' ||
                resourceIds.has(value.type)
            ) {
                throw new Error('Invalid resource snapshot');
            }

            resourceIds.add(value.type);

            const entry = [...this.resources.values()].find((e) => {
                return e.owned && e.def.stableId === value.type;
            });

            if (!entry) {
                throw new Error('Unknown resource snapshot');
            }

            resourceUpdates.push({ entry, value: entry.read(value.value, ctx) });
        }

        if (
            resourceIds.size !==
            [...this.resources.values()].filter((e) => {
                return e.owned && e.def.stableId;
            }).length
        ) {
            throw new Error('Resource snapshot schemas mismatch');
        }

        this.reset();
        this.epoch = epoch;

        try {
            this.generations = [...generations];
            this.entities = Array.from({ length: generations.length });
            this.free.length = 0;

            for (let id = 0; id < generations.length; id++) {
                const generation = ids.get(id);

                if (generation === undefined) {
                    if (generations[id]! < MAX_GENERATION) {
                        this.free.push(id);
                    }
                } else {
                    this.entities[id] = new Entity(this, id, generation, epoch);
                }
            }

            // Bare entities тоже меняют query membership, даже если ни одного component payload нет.
            this.changedStructure();

            for (const e of prepared) {
                for (const { store, value } of e.values) {
                    if (store.def.kind === 'multi') {
                        const entity = this.entities[e.id]!;
                        const multi = this.multi(entity, store.def as MultiDef<object>);

                        for (const item of value as object[]) {
                            multi.add(item);
                        }
                    } else {
                        this.install(e.id, store, value);

                        if (store.def.kind === 'relation') {
                            this.addInverse(store, e.id, value as EntityGID[]);
                        }
                    }
                }
            }

            for (const update of resourceUpdates) {
                update.entry.replace(update.value);
            }

            this.invoke(applyState);
            this.invoke(() => {
                return onRestored?.(this);
            });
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

        this.entities = [];
        this.generations = [];
        this.free.length = 0;
        this.epoch++;
        this.changedStructure();

        try {
            for (const store of this.stores.values()) {
                for (const id of [...store.values.keys()]) {
                    try {
                        this.deleteStore(id, store);
                    } catch (e) {
                        errors.push(e);
                    }
                }

                store.bits.fill(0);
            }

            this.inverse.clear();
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

        for (const [key, resource] of this.resources) {
            this.resources.delete(key);
            run(() => {
                return resource.remove();
            });
        }

        run(() => {
            return this.events.dispose();
        });

        for (const store of this.stores.values()) {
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
        this.runtimeStores.length = 0;
        this.stores.clear();
        this.types.clear();
        this.stableTypes.clear();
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
