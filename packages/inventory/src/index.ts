/** Количество одного ресурса в одном хранилище. */
export interface InventoryRequest {
    readonly storageId: string;
    readonly resource: string;
    readonly amount: number;
}

declare const tokenBrand: unique symbol;

/** Одноразовый токен, действительный только в создавшем его Inventory. */
export interface InventoryToken {
    readonly [tokenBrand]: true;
}

type Quantities = Map<string, number>;
type Group = Map<string, Quantities>;

interface Storage {
    readonly quantities: Quantities;
    readonly held: Quantities;
}

/** Проверяет идентификатор без преобразования пользовательских ключей. */
function checkKey(key: string): void {
    if (typeof key !== 'string' || key.length === 0) {
        throw new TypeError('Inventory keys must be nonempty strings');
    }
}

/** Проверяет целое количество в безопасном диапазоне JavaScript. */
function checkAmount(amount: number): void {
    if (!Number.isSafeInteger(amount) || amount < 0) {
        throw new RangeError('Inventory amounts must be nonnegative safe integers');
    }
}

/** Проверяет сумму до изменения хранилища. */
function sum(left: number, right: number): number {
    const result = left + right;

    checkAmount(result);

    return result;
}

/** Изменяет количество, удаляя пустые записи. */
function setAmount(values: Quantities, resource: string, amount: number): void {
    if (amount === 0) {
        values.delete(resource);
    } else {
        values.set(resource, amount);
    }
}

/** Количественные хранилища с атомарным резервированием и переносом. */
export class Inventory {
    private readonly stores = new Map<string, Storage>();

    private readonly reservations = new Map<InventoryToken, Group>();

    /** Создаёт пустое хранилище. Возвращает false при повторном ID. */
    createStorage(id: string): boolean {
        checkKey(id);

        if (this.stores.has(id)) {
            return false;
        }

        this.stores.set(id, { quantities: new Map(), held: new Map() });

        return true;
    }

    /** Проверяет существование хранилища. */
    hasStorage(id: string): boolean {
        checkKey(id);

        return this.stores.has(id);
    }

    /** Удаляет только пустое хранилище без активных резервов. */
    removeStorage(id: string): boolean {
        checkKey(id);
        const store = this.stores.get(id);

        if (!store || store.quantities.size !== 0 || store.held.size !== 0) {
            return false;
        }

        return this.stores.delete(id);
    }

    /** Возвращает полное количество ресурса или 0 для неизвестного ключа. */
    amount(id: string, resource: string): number {
        checkKey(id);
        checkKey(resource);

        return this.stores.get(id)?.quantities.get(resource) ?? 0;
    }

    /** Возвращает количество за вычетом активных резервов. */
    available(id: string, resource: string): number {
        checkKey(id);
        checkKey(resource);
        const store = this.stores.get(id);

        return (store?.quantities.get(resource) ?? 0) - (store?.held.get(resource) ?? 0);
    }

    /** Добавляет ресурс в существующее хранилище. */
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

    /** Резервирует всю группу или возвращает undefined без изменений. */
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

    /** Освобождает резерв. Повторный или чужой токен возвращает false. */
    release(token: InventoryToken): boolean {
        const group = this.reservations.get(token);

        if (!group) {
            return false;
        }

        this.releaseGroup(token, group);

        return true;
    }

    /** Списывает резерв или переносит его в указанное хранилище целиком. */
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

    /** Переносит доступный ресурс между существующими хранилищами. */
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

    /** Удаляет удержания по уже проверенному токену. */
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
