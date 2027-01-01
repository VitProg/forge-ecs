import type { CodecContext } from '../descriptors.js';
import type {
    StateDef,
    StateDispatchObservation,
    StateHandle,
    StateHost,
} from './types.js';

export const takeBatch = Symbol('state.takeBatch');
export const restoreData = Symbol('state.restoreData');

export type SectionRecord = object;
export type SectionName<Sections extends SectionRecord> = Extract<keyof Sections, string>;
export type NumericKey<Data extends object> = {
    [Key in keyof Data]-?: Data[Key] extends number ? Key : never;
}[keyof Data];

export interface PendingBatch {
    observation?: Omit<StateDispatchObservation, 'stage' | 'error'>;
    send(): void;
    commit(): void;
    rollback(): void;
}

export interface StateNode {
    read(): object;

    hasChanges(): boolean;

    markAllDirty(): void;

    clearDirty(): void;

    dispose(): void;

    readonly debugVersion: number;

    readonly debugDirtyMask: number;

    [takeBatch](send: (dirty: number) => void, host: StateHost): PendingBatch | undefined;

    [restoreData](value: object): void;
}

export interface StateEntry {
    readonly definition: StateDispatchObservation['definition'];
    readonly value: StateNode;

    readonly stableId: string;

    capture(): PendingBatch | undefined;

    save(context: CodecContext): unknown;

    prepare(value: unknown, context: CodecContext): () => void;

    dispose(): void;
}
