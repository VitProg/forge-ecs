import type { Entity } from '../entity.js';
import { MAX_GENERATION } from './snapshot/schema.js';

/** Owns entity slot allocation, generation recycling, and active-slot storage. */
export class EntitySlots {
    private generations: number[] = [];

    private entities: (Entity | undefined)[] = [];

    private free: number[] = [];

    get length(): number {
        return this.entities.length;
    }

    getGeneration(id: number): number | undefined {
        return this.generations[id];
    }

    allGenerations(): readonly number[] {
        return this.generations;
    }

    get(id: number): Entity | undefined {
        return this.entities[id];
    }

    values(): readonly (Entity | undefined)[] {
        return this.entities;
    }

    create(createEntity: (id: number, generation: number) => Entity): Entity {
        const id = this.free.pop() ?? this.generations.length;

        if (this.generations[id] === undefined) {
            this.generations[id] = 0;
        }

        const generation = this.generations[id]!;
        const entity = createEntity(id, generation);

        this.entities[id] = entity;

        return entity;
    }

    invalidate(id: number): void {
        this.entities[id] = undefined;
        this.generations[id] = this.generations[id]! + 1;
    }

    recycle(id: number): void {
        if (this.generations[id]! < MAX_GENERATION) {
            this.free.push(id);
        }
    }

    replace(
        generations: readonly number[],
        entities: readonly (Entity | undefined)[],
        free: readonly number[],
    ): void {
        this.generations = [...generations];
        this.entities = [...entities];
        this.free = [...free];
    }

    clear(): void {
        this.generations = [];
        this.entities = [];
        this.free = [];
    }
}
