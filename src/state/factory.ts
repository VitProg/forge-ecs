import { event, resource } from '../descriptors.js';
import type {
    StateChanged,
    StateDef,
    StateOptions,
    StateHandle,
    DefaultStateSections,
} from './types.js';
import type { SectionRecord } from './internal.js';

/** Creates a typed, class-free state descriptor. */
export function state<
    Data extends object,
    const Sections extends SectionRecord = DefaultStateSections,
    Runtime = undefined,
    Actions extends object = Record<never, never>,
>(
    options: StateOptions<Data, Sections, Runtime, Actions>,
): StateDef<Data, Actions, Sections, Runtime> {
    if (typeof options.stableId !== 'string' || options.stableId.length === 0) {
        throw new Error('State requires a non-empty stableId');
    }

    const debug = {
        ...(options.name === undefined ? {} : { name: options.name }),
        ...(options.description === undefined
            ? {}
            : { description: options.description }),
    };
    const handleType = (
        value: StateHandle<Data, Actions, Sections>,
    ): StateHandle<Data, Actions, Sections> => {
        return value;
    };

    return Object.freeze({
        stableId: options.stableId,
        ...(options.name === undefined ? {} : { name: options.name }),
        ...(options.description === undefined
            ? {}
            : { description: options.description }),
        key: Symbol(options.name),
        changedEvent: event<StateChanged<Data, Actions, Sections>>(debug),
        resource: resource<StateHandle<Data, Actions, Sections>>(debug),
        type: handleType,
        options,
    }) as StateDef<Data, Actions, Sections, Runtime>;
}
