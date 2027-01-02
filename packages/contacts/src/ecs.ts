import { event, resource } from '@forge-ecs/core';
import type { EntityGID, FeatureDef, World } from '@forge-ecs/core';
import { createFeature } from '@forge-ecs/core';
import { ContactTracker } from './tracker.js';
import type { ContactGeometry, ContactTransition, ExitReason } from './types.js';

/**
 * Narrowphase observation for one pair in a complete frame. For duplicate
 * undirected pairs, the last submitted geometry and its TOI are used together.
 */
export interface ContactsNarrowphaseResult {
    readonly a: EntityGID;
    readonly b: EntityGID;
    /** Normal must point from a to b, matching ContactGeometry's tracker contract. */
    readonly geometry: ContactGeometry;
    /** Optional normalized TOI supplied by the backend for this exact geometry. */
    readonly toi?: number;
}

/** Explicit end reason for a known pair, including a deleted endpoint GID. */
export interface ContactsExclusion {
    readonly a: EntityGID;
    readonly b: EntityGID;
    readonly reason: ExitReason;
}

/** Complete pair data returned by one provider pass. */
export interface ContactsCompleteCollection {
    readonly complete: true;
    readonly contacts: readonly ContactsNarrowphaseResult[];
    readonly exclusions?: readonly ContactsExclusion[];
}

/** Aborted provider pass. Any accompanying partial data is ignored. */
export interface ContactsIncompleteCollection {
    readonly complete: false;
    readonly diagnostic?: string;
}

/** One complete or explicitly incomplete narrowphase pass. */
export type ContactsCollectResult =
    ContactsCompleteCollection | ContactsIncompleteCollection;

/** Policy for an exception raised by collection or frame validation. */
export type ContactsErrorPolicy = 'abort' | 'throw';

/** ECS adapter setup. The system runs in fixed phase after movement by order. */
export interface ContactsFeatureOptions {
    readonly collect: (world: World) => ContactsCollectResult;
    readonly order?: number;
    readonly onError?: (error: unknown, world: World) => ContactsErrorPolicy;
}

/**
 * Event payload for one committed transition. TOI is present only when the
 * narrowphase supplied it for this pair and is undefined for exits.
 */
export interface ContactsTransitionPayload extends ContactTransition {
    readonly toi?: number;
}

/** Immutable contact lifecycle event. Receivers must be registered before the first send. */
export const ContactsTransition = event<ContactsTransitionPayload>({
    name: 'contacts.transition',
    clone: cloneTransition,
});

/** Bounded resource diagnostics for one World-owned tracker. */
export interface ContactsDiagnostics {
    readonly committedFrames: number;
    readonly incompleteFrames: number;
    readonly abortedFrames: number;
    readonly eventOverflowFrames: number;
    readonly lastDiagnostic?: string;
}

/** Runtime tracker and bounded diagnostics owned by a World resource. */
export class ContactsRuntime {
    public readonly tracker = new ContactTracker();

    private epoch: number;

    private committed = 0;

    private incomplete = 0;

    private aborted = 0;

    private overflows = 0;

    private diagnostic: string | undefined;

    /** Creates runtime state at the World's current entity epoch. */
    public constructor(entityEpoch: number) {
        this.epoch = entityEpoch;
    }

    /** Synchronizes reset/load generations, clearing old derived contacts silently. */
    public synchronizeEpoch(entityEpoch: number): void {
        if (this.epoch === entityEpoch) {
            return;
        }

        this.tracker.clear();
        this.epoch = entityEpoch;
        this.diagnostic = undefined;
    }

    /** Returns a copied diagnostics projection with a bounded message. */
    public get diagnostics(): ContactsDiagnostics {
        return Object.freeze({
            committedFrames: this.committed,
            incompleteFrames: this.incomplete,
            abortedFrames: this.aborted,
            eventOverflowFrames: this.overflows,
            ...(this.diagnostic === undefined ? {} : { lastDiagnostic: this.diagnostic }),
        });
    }

    /** Clears derived state and bounded diagnostic text. */
    public clear(): void {
        this.tracker.clear();
        this.diagnostic = undefined;
    }

    /** Records a completed frame. */
    public recordCommit(): void {
        this.committed += 1;
        this.diagnostic = undefined;
    }

    /** Records an incomplete provider result. */
    public recordIncomplete(message?: string): void {
        this.incomplete += 1;
        this.diagnostic = boundedText(
            message ?? 'Provider returned an incomplete frame.',
        );
    }

    /** Records a failed collection or validation pass without retaining arbitrary errors. */
    public recordAbort(error: unknown): void {
        this.aborted += 1;
        this.diagnostic = summarizeError(error);
    }

    /** Records tracker event-budget overflow. */
    public recordOverflow(): void {
        this.overflows += 1;
        this.diagnostic = 'Contact transition event budget exceeded.';
    }
}

/** World-owned runtime resource. Core reset retains it and dispose invokes its onDelete. */
export const ContactsRuntimeResource = resource<ContactsRuntime>({
    name: 'contacts.runtime',
    onDelete(runtime) {
        runtime.clear();
    },
});

/** Creates the optional ECS feature; the package root remains ECS-independent. */
export function createContactsFeature(options: ContactsFeatureOptions): FeatureDef {
    if (typeof options.collect !== 'function') {
        throw new TypeError('Contacts collect must be a function.');
    }

    const order = options.order ?? 0;

    if (!Number.isFinite(order)) {
        throw new RangeError('Contacts system order must be finite.');
    }

    return createFeature({
        registerTypes(world) {
            world.types.event(ContactsTransition)
                .resource(ContactsRuntimeResource);
        },
        registerServices(world) {
            if (world.tryGetResource(ContactsRuntimeResource)) {
                throw new Error('Contacts runtime is already registered in this World.');
            }

            world.setResource(
                ContactsRuntimeResource,
                new ContactsRuntime(world.entityEpoch),
            );
        },
        registerSystems(world) {
            world.systems.addFixed(
                {
                    name: 'contacts.collect-and-publish',
                    description:
                        'Commits complete narrowphase frames as immutable events.',
                    update(dtSeconds, ecs) {
                        updateContacts(options, dtSeconds, ecs);
                    },
                    destroy(ecs) {
                        const runtime = ecs.tryGetResource(ContactsRuntimeResource);

                        runtime?.clear();
                    },
                },
                order,
            );
        },
    });
}

function updateContacts(
    options: ContactsFeatureOptions,
    dtSeconds: number,
    world: World,
): void {
    const runtime = world.getResource(ContactsRuntimeResource);

    runtime.synchronizeEpoch(world.entityEpoch);

    let collected: ContactsCollectResult;

    try {
        collected = options.collect(world);
    } catch (error) {
        runtime.recordAbort(error);
        handleCollectionError(options, error, world);

        return;
    }

    if (!isRecord(collected) || typeof collected.complete !== 'boolean') {
        const error = new TypeError('Contacts collect must return a complete flag.');

        runtime.recordAbort(error);
        handleCollectionError(options, error, world);

        return;
    }

    if (!collected.complete) {
        runtime.recordIncomplete(
            typeof collected.diagnostic === 'string' ? collected.diagnostic : undefined,
        );

        return;
    }

    let began = false;

    try {
        const contacts = collected.contacts;
        const exclusions = collected.exclusions ?? [];

        if (!Array.isArray(contacts) || !Array.isArray(exclusions)) {
            throw new TypeError('Complete contacts collection requires arrays.');
        }

        validateCollection(world, contacts, exclusions);
        runtime.tracker.beginFrame(dtSeconds);
        began = true;
        const toiByPair = new Map<string, number | undefined>();

        for (const contact of contacts) {
            const a = copyGid(contact.a);
            const b = copyGid(contact.b);

            runtime.tracker.submit(a, b, contact.geometry);
            toiByPair.set(pairKey(a, b), contact.toi);
        }

        for (const exclusion of exclusions) {
            runtime.tracker.exclude(
                copyGid(exclusion.a),
                copyGid(exclusion.b),
                exclusion.reason,
            );
        }

        const committed = runtime.tracker.endFrame();

        began = false;

        if (!committed.committed) {
            runtime.recordOverflow();

            return;
        }

        for (const transition of committed.events) {
            const toi =
                transition.type === 'exit'
                    ? undefined
                    : toiByPair.get(pairKey(transition.a, transition.b));

            world.sendEvent(ContactsTransition, transitionWithToi(transition, toi));
        }

        runtime.recordCommit();
    } catch (error) {
        if (began) {
            runtime.tracker.abortFrame();
        }

        runtime.recordAbort(error);
        handleCollectionError(options, error, world);
    }
}

function validateCollection(
    world: World,
    contacts: readonly ContactsNarrowphaseResult[],
    exclusions: readonly ContactsExclusion[],
): void {
    let worldToken: symbol | undefined;
    const validateIdentity = (gid: EntityGID, requireCurrentEpoch: boolean): void => {
        validateGid(gid);

        if (requireCurrentEpoch && gid.epoch !== world.entityEpoch) {
            throw new Error('Contact GID belongs to a different World epoch.');
        }

        if (worldToken === undefined) {
            worldToken = gid.world;
        }

        if (worldToken !== gid.world) {
            throw new Error('A contacts frame cannot mix World identities.');
        }
    };

    for (const contact of contacts) {
        if (!isRecord(contact)) {
            throw new TypeError('Invalid narrowphase contact.');
        }

        validateIdentity(contact.a, true);
        validateIdentity(contact.b, true);

        if (sameGid(contact.a, contact.b)) {
            throw new RangeError('A contact pair must have distinct endpoints.');
        }

        if (!world.resolve(contact.a) || !world.resolve(contact.b)) {
            throw new Error('A contact endpoint is stale; report it as an exclusion.');
        }

        if (
            contact.toi !== undefined &&
            (!Number.isFinite(contact.toi) || contact.toi < 0 || contact.toi > 1)
        ) {
            throw new RangeError('Contact TOI must be finite and normalized to [0, 1].');
        }
    }

    for (const exclusion of exclusions) {
        if (!isRecord(exclusion)) {
            throw new TypeError('Invalid contact exclusion.');
        }

        validateIdentity(exclusion.a, false);
        validateIdentity(exclusion.b, false);

        if (sameGid(exclusion.a, exclusion.b)) {
            throw new RangeError('An exclusion pair must have distinct endpoints.');
        }
    }
}

function handleCollectionError(
    options: ContactsFeatureOptions,
    error: unknown,
    world: World,
): void {
    const policy = options.onError?.(error, world) ?? 'throw';

    if (policy !== 'abort' && policy !== 'throw') {
        throw new TypeError('Contacts error policy must return abort or throw.');
    }

    if (policy === 'throw') {
        throw error;
    }
}

function transitionWithToi(
    transition: ContactTransition,
    toi: number | undefined,
): ContactsTransitionPayload {
    const base = {
        type: transition.type,
        a: transition.a,
        b: transition.b,
        frame: transition.frame,
        duration: transition.duration,
        geometry: transition.geometry,
        ...(transition.reason === undefined ? {} : { reason: transition.reason }),
    };

    return Object.freeze(toi === undefined ? base : { ...base, toi });
}

function cloneTransition(value: ContactsTransitionPayload): ContactsTransitionPayload {
    const base = {
        type: value.type,
        a: copyGid(value.a),
        b: copyGid(value.b),
        frame: value.frame,
        duration: value.duration,
        geometry: Object.freeze({
            normal: Object.freeze({
                x: value.geometry.normal.x,
                y: value.geometry.normal.y,
            }),
            point: Object.freeze({
                x: value.geometry.point.x,
                y: value.geometry.point.y,
            }),
            penetration: value.geometry.penetration,
        }),
        ...(value.reason === undefined ? {} : { reason: value.reason }),
    };

    return Object.freeze(value.toi === undefined ? base : { ...base, toi: value.toi });
}

function copyGid(gid: EntityGID): EntityGID {
    return Object.freeze({
        world: gid.world,
        epoch: gid.epoch,
        id: gid.id,
        generation: gid.generation,
    });
}

function validateGid(gid: EntityGID): void {
    if (
        !gid ||
        typeof gid.world !== 'symbol' ||
        !Number.isSafeInteger(gid.epoch) ||
        gid.epoch < 0 ||
        !Number.isSafeInteger(gid.id) ||
        gid.id < 0 ||
        !Number.isSafeInteger(gid.generation) ||
        gid.generation < 0
    ) {
        throw new TypeError('Contact GID is malformed.');
    }
}

function sameGid(a: EntityGID, b: EntityGID): boolean {
    return (
        a.world === b.world &&
        a.epoch === b.epoch &&
        a.id === b.id &&
        a.generation === b.generation
    );
}

function pairKey(a: EntityGID, b: EntityGID): string {
    const left = identityKey(a);
    const right = identityKey(b);

    return left <= right ? `${left}>${right}` : `${right}>${left}`;
}

function identityKey(gid: EntityGID): string {
    return `${gid.epoch}:${gid.id}:${gid.generation}`;
}

function summarizeError(error: unknown): string {
    if (error instanceof Error) {
        return boundedText(`${error.name}: ${error.message}`);
    }

    return boundedText(String(error));
}

function boundedText(value: string): string {
    return value.slice(0, 256);
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}
