/** Quantity of one resource in one storage. */
export interface InventoryRequest {
    readonly storageId: string;
    readonly resource: string;
    readonly amount: number;
}

declare const tokenBrand: unique symbol;

/** Single-use token valid only for the Inventory that created it. */
export interface InventoryToken {
    readonly [tokenBrand]: true;
}

type Quantities = Map<string, number>;
type Group = Map<string, Quantities>;

interface Storage {
    readonly quantities: Quantities;
    readonly held: Quantities;
}

/** Validates an identifier without transforming user keys. */
function checkKey(key: string): void {
    if (typeof key !== 'string' || key.length === 0) {
        throw new TypeError('Inventory keys must be nonempty strings');
    }
}

/** Validates an integer quantity within the safe JavaScript range. */
function checkAmount(amount: number): void {
    if (!Number.isSafeInteger(amount) || amount < 0) {
        throw new RangeError('Inventory amounts must be nonnegative safe integers');
    }
}

/** Validates the sum before changing storage. */
function sum(left: number, right: number): number {
    const result = left + right;

    checkAmount(result);

    return result;
}

/** Changes a quantity and removes empty entries. */
function setAmount(values: Quantities, resource: string, amount: number): void {
    if (amount === 0) {
        values.delete(resource);
    } else {
        values.set(resource, amount);
    }
}

/** Quantitative storage with atomic reservations and transfers. */
export class Inventory {
    private readonly stores = new Map<string, Storage>();

    private readonly reservations = new Map<InventoryToken, Group>();

    /** Creates empty storage. Returns false for a duplicate ID. */
    createStorage(id: string): boolean {
        checkKey(id);

        if (this.stores.has(id)) {
            return false;
        }

        this.stores.set(id, { quantities: new Map(), held: new Map() });

        return true;
    }

    /** Checks whether storage exists. */
    hasStorage(id: string): boolean {
        checkKey(id);

        return this.stores.has(id);
    }

    /** Removes only empty storage without active reservations. */
    removeStorage(id: string): boolean {
        checkKey(id);
        const store = this.stores.get(id);

        if (!store || store.quantities.size !== 0 || store.held.size !== 0) {
            return false;
        }

        return this.stores.delete(id);
    }

    /** Returns the total quantity, or 0 for an unknown key. */
    amount(id: string, resource: string): number {
        checkKey(id);
        checkKey(resource);

        return this.stores.get(id)?.quantities.get(resource) ?? 0;
    }

    /** Returns the quantity after subtracting active reservations. */
    available(id: string, resource: string): number {
        checkKey(id);
        checkKey(resource);
        const store = this.stores.get(id);

        return (store?.quantities.get(resource) ?? 0) - (store?.held.get(resource) ?? 0);
    }

    /** Adds a resource to existing storage. */
    deposit(id: string, resource: string, amount: number): boolean {
        checkKey(id);
        checkKey(resource);
        checkAmount(amount);
        const store = this.stores.get(id);

        if (!store) {
            return false;
        }

        setAmount(
            store.quantities,
            resource,
            sum(store.quantities.get(resource) ?? 0, amount),
        );

        return true;
    }

    /** Reserves the whole group or returns undefined without changes. */
    reserve(requests: readonly InventoryRequest[]): InventoryToken | undefined {
        if (requests.length === 0) {
            throw new RangeError('Inventory reservation must not be empty');
        }

        const group: Group = new Map();

        for (const { storageId, resource, amount } of requests) {
            checkKey(storageId);
            checkKey(resource);
            checkAmount(amount);

            if (amount === 0) {
                throw new RangeError('Reserved amounts must be positive');
            }

            let values = group.get(storageId);

            if (!values) {
                values = new Map();
                group.set(storageId, values);
            }

            values.set(resource, sum(values.get(resource) ?? 0, amount));
        }

        for (const [id, values] of group) {
            for (const [resource, amount] of values) {
                if (this.available(id, resource) < amount) {
                    return undefined;
                }
            }
        }

        const token = Object.freeze({}) as InventoryToken;

        for (const [id, values] of group) {
            const store = this.stores.get(id)!;

            for (const [resource, amount] of values) {
                store.held.set(resource, sum(store.held.get(resource) ?? 0, amount));
            }
        }

        this.reservations.set(token, group);

        return token;
    }

    /** Releases a reservation. Returns false for a reused or foreign token. */
    release(token: InventoryToken): boolean {
        const group = this.reservations.get(token);

        if (!group) {
            return false;
        }

        this.releaseGroup(token, group);

        return true;
    }

    /** Consumes a reservation or transfers it to the specified storage in full. */
    commit(token: InventoryToken, destination?: string): boolean {
        const group = this.reservations.get(token);

        if (!group) {
            return false;
        }

        if (destination !== undefined) {
            checkKey(destination);
        }

        const target =
            destination === undefined ? undefined : this.stores.get(destination);

        if (destination !== undefined && !target) {
            return false;
        }

        const incoming: Quantities = new Map();

        if (target) {
            for (const [id, values] of group) {
                if (id === destination) {
                    continue;
                }

                for (const [resource, amount] of values) {
                    incoming.set(resource, sum(incoming.get(resource) ?? 0, amount));
                }
            }

            for (const [resource, amount] of incoming) {
                sum(target.quantities.get(resource) ?? 0, amount);
            }
        }

        for (const [id, values] of group) {
            if (id === destination) {
                continue;
            }

            const source = this.stores.get(id)!;

            for (const [resource, amount] of values) {
                setAmount(
                    source.quantities,
                    resource,
                    source.quantities.get(resource)! - amount,
                );
            }
        }

        if (target) {
            for (const [resource, amount] of incoming) {
                target.quantities.set(
                    resource,
                    sum(target.quantities.get(resource) ?? 0, amount),
                );
            }
        }

        this.releaseGroup(token, group);

        return true;
    }

    /** Transfers an available resource between existing storages. */
    transfer(from: string, to: string, resource: string, amount: number): boolean {
        checkKey(from);
        checkKey(to);
        checkKey(resource);
        checkAmount(amount);
        const source = this.stores.get(from);
        const target = this.stores.get(to);

        if (!source || !target || this.available(from, resource) < amount) {
            return false;
        }

        if (from === to || amount === 0) {
            return true;
        }

        const total = sum(target.quantities.get(resource) ?? 0, amount);

        setAmount(
            source.quantities,
            resource,
            (source.quantities.get(resource) ?? 0) - amount,
        );
        target.quantities.set(resource, total);

        return true;
    }

    /** Removes holds for a previously validated token. */
    private releaseGroup(token: InventoryToken, group: Group): void {
        for (const [id, values] of group) {
            const held = this.stores.get(id)!.held;

            for (const [resource, amount] of values) {
                setAmount(held, resource, held.get(resource)! - amount);
            }
        }

        this.reservations.delete(token);
    }
}
