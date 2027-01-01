import type {
    ComponentDef,
    EntityGID,
    MultiDef,
    RelationDef,
    TagDef,
} from './descriptors.js';
import type {
    ComponentEntries,
    ComponentToken,
    EntityRef,
    EntityTypeDef,
} from './query-filters.js';
import type { MultiValue } from './multi.js';
import type { World } from './world.js';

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
