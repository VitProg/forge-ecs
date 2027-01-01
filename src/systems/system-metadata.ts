import type { SystemMetadata } from './system-types.js';

const systemMetadata = new WeakMap<object, SystemMetadata>();

export function setSystemMetadata(system: object, metadata: SystemMetadata): void {
    systemMetadata.set(system, metadata);
}

export function getSystemMetadata(system: object): SystemMetadata | undefined {
    return systemMetadata.get(system);
}
