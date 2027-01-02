import type { EntityGID, FeatureDef, World } from '@forge-ecs/core';
import {
    ContactsRuntimeResource,
    createContactsFeature,
} from '@forge-ecs/contacts/ecs';
import type {
    ContactsCollectResult,
    ContactsExclusion,
    ContactsErrorPolicy,
} from '@forge-ecs/contacts/ecs';
import { getRapierBody, getRapierColliders, readRapierContactSamples } from './feature.js';

/** Fixed-order setup for the Rapier-to-Contacts convenience feature. */
export interface RapierContactsFeatureOptions {
    /** Must be greater than the order passed to createRapier2dFeature. Defaults to 1. */
    readonly order?: number;
    readonly onError?: (error: unknown, world: World) => ContactsErrorPolicy;
}

/** Creates the Contacts ECS feature with a complete frame collected from Rapier manifolds. */
export function createRapierContactsFeature(
    options: RapierContactsFeatureOptions = {},
): FeatureDef {
    const order = options.order ?? 1;

    if (!Number.isFinite(order)) {
        throw new RangeError('Rapier contacts system order must be finite');
    }

    const featureOptions = {
        collect: createRapierContactsCollector(),
        order,
        ...(options.onError ? { onError: options.onError } : {}),
    };

    return createContactsFeature(featureOptions);
}

/** Creates a per-provider, per-World complete-frame collector for actual Rapier contacts. */
export function createRapierContactsCollector(): (world: World) => ContactsCollectResult {
    const states = new WeakMap<World, CollectorState>();

    return (world) => {
        const frame = readRapierContactSamples(world);

        if (!frame.complete) {
            return Object.freeze({
                complete: false,
                ...(frame.diagnostic === undefined ? {} : { diagnostic: frame.diagnostic }),
            });
        }

        let state = states.get(world);

        if (!state || state.epoch !== world.entityEpoch) {
            state = { epoch: world.entityEpoch, rapierPairs: new Map() };
            states.set(world, state);
        }

        const contacts = frame.contacts;
        const currentPairs = new Set(contacts.map((contact) => pairKey(contact.a, contact.b)));
        const contactRuntime = world.tryGetResource(ContactsRuntimeResource);
        const activePairs = contactRuntime?.tracker.snapshot(contactRuntime.tracker.activePairCount) ?? [];
        const activePairKeys = new Set(activePairs.map((pair) => pairKey(pair.a, pair.b)));
        const exclusions: ContactsExclusion[] = [];

        for (const contact of contacts) {
            const key = pairKey(contact.a, contact.b);
            state.rapierPairs.set(key, { a: contact.a, b: contact.b });
        }

        for (const [key, pair] of state.rapierPairs) {
            if (currentPairs.has(key)) continue;

            if (!activePairKeys.has(key)) {
                state.rapierPairs.delete(key);
                continue;
            }

            const a = world.resolve(pair.a);
            const b = world.resolve(pair.b);

            if (!a || !b) {
                exclusions.push({ a: pair.a, b: pair.b, reason: 'destroyed' });
                continue;
            }

            if (!getRapierBody(world, pair.a) || !getRapierBody(world, pair.b) ||
                getRapierColliders(world, pair.a).length === 0 || getRapierColliders(world, pair.b).length === 0) {
                exclusions.push({ a: pair.a, b: pair.b, reason: 'removed' });
            }
        }

        return Object.freeze({
            complete: true,
            contacts: Object.freeze(contacts),
            exclusions: Object.freeze(exclusions),
        });
    };
}

interface CollectorState {
    readonly epoch: number;
    readonly rapierPairs: Map<string, { readonly a: EntityGID; readonly b: EntityGID }>;
}

function pairKey(a: EntityGID, b: EntityGID): string {
    const first = compareGid(a, b) <= 0 ? a : b;
    const second = first === a ? b : a;

    return `${gidKey(first)}>${gidKey(second)}`;
}

function compareGid(a: EntityGID, b: EntityGID): number {
    if (a.epoch !== b.epoch) return a.epoch - b.epoch;
    if (a.id !== b.id) return a.id - b.id;
    return a.generation - b.generation;
}

function gidKey(gid: EntityGID): string {
    return `${gid.epoch}:${gid.id}:${gid.generation}`;
}
