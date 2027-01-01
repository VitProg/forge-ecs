import assert from 'node:assert/strict';
import test from 'node:test';
import { Inventory } from '../dist/src/index.js';

function setup() {
    const inventory = new Inventory();

    for (const id of ['warehouse', 'workshop', 'truck']) {
        inventory.createStorage(id);
    }

    return inventory;
}

test('ключи прототипа остаются обычными ресурсами и ID', () => {
    const inv = new Inventory();

    for (const key of ['constructor', '__proto__', 'toString']) {
        assert.equal(inv.createStorage(key), true);
        assert.equal(inv.createStorage(key), false);
        assert.equal(inv.deposit(key, key, 3), true);
        assert.equal(inv.amount(key, key), 3);
        const token = inv.reserve([{ storageId: key, resource: key, amount: 2 }]);

        assert.equal(inv.available(key, key), 1);
        assert.equal(inv.commit(token), true);
        assert.equal(inv.amount(key, key), 1);
    }
});

test('групповой резерв атомарен при нехватке и повторных ключах', () => {
    const inv = setup();

    inv.deposit('warehouse', 'wood', 5);
    inv.deposit('warehouse', 'stone', 2);
    assert.equal(
        inv.reserve([
            { storageId: 'warehouse', resource: 'wood', amount: 3 },
            { storageId: 'warehouse', resource: 'wood', amount: 3 },
            { storageId: 'warehouse', resource: 'stone', amount: 1 },
        ]),
        undefined,
    );
    assert.equal(inv.available('warehouse', 'wood'), 5);
    assert.equal(inv.available('warehouse', 'stone'), 2);
    const token = inv.reserve([
        { storageId: 'warehouse', resource: 'wood', amount: 2 },
        { storageId: 'warehouse', resource: 'wood', amount: 3 },
        { storageId: 'warehouse', resource: 'stone', amount: 2 },
    ]);

    assert.ok(token);
    assert.equal(
        inv.reserve([{ storageId: 'warehouse', resource: 'wood', amount: 1 }]),
        undefined,
    );
    assert.equal(inv.transfer('warehouse', 'truck', 'wood', 1), false);
    assert.equal(inv.commit(token), true);
    assert.equal(inv.amount('warehouse', 'wood'), 0);
    assert.equal(inv.amount('warehouse', 'stone'), 0);
});

test('токены принадлежат одному экземпляру и используются один раз', () => {
    const inv = setup();
    const other = setup();

    inv.deposit('warehouse', 'wood', 4);
    const token = inv.reserve([{ storageId: 'warehouse', resource: 'wood', amount: 3 }]);

    assert.ok(token);
    assert.equal(other.release(token), false);
    assert.equal(other.commit(token), false);
    assert.equal(inv.commit({}), false);
    assert.equal(inv.release(token), true);
    assert.equal(inv.release(token), false);
    assert.equal(inv.commit(token), false);
    assert.equal(inv.available('warehouse', 'wood'), 4);
});

test('перенос резерва сохраняет сумму и позволяет отменить до или после забора', () => {
    const inv = setup();

    inv.deposit('warehouse', 'ore', 8);
    let token = inv.reserve([{ storageId: 'warehouse', resource: 'ore', amount: 3 }]);

    assert.ok(token);
    assert.equal(inv.release(token), true);
    token = inv.reserve([{ storageId: 'warehouse', resource: 'ore', amount: 3 }]);
    assert.ok(token);
    assert.equal(inv.commit(token, 'truck'), true);
    assert.equal(inv.release(token), false);
    assert.equal(inv.transfer('truck', 'warehouse', 'ore', 3), true);
    assert.equal(inv.amount('warehouse', 'ore') + inv.amount('truck', 'ore'), 8);
    assert.equal(inv.transfer('truck', 'warehouse', 'ore', 3), false);
});

test('многоисточниковый перенос учитывает целевое хранилище', () => {
    const inv = setup();

    inv.deposit('warehouse', 'wood', 5);
    inv.deposit('truck', 'wood', 2);
    const token = inv.reserve([
        { storageId: 'warehouse', resource: 'wood', amount: 3 },
        { storageId: 'truck', resource: 'wood', amount: 2 },
    ]);

    assert.ok(token);
    assert.equal(inv.commit(token, 'truck'), true);
    assert.equal(inv.amount('warehouse', 'wood'), 2);
    assert.equal(inv.amount('truck', 'wood'), 5);
    assert.equal(inv.available('truck', 'wood'), 5);
});

test('некорректные количества и переполнение не меняют данные', () => {
    const inv = setup();

    inv.deposit('warehouse', 'wood', 5);
    inv.deposit('truck', 'wood', Number.MAX_SAFE_INTEGER);

    for (const amount of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
        assert.throws(() => {
            return inv.deposit('warehouse', 'wood', amount);
        }, RangeError);
        assert.throws(() => {
            return inv.transfer('warehouse', 'truck', 'wood', amount);
        }, RangeError);
        assert.throws(() => {
            return inv.reserve([{ storageId: 'warehouse', resource: 'wood', amount }]);
        }, RangeError);
    }

    assert.throws(() => {
        return inv.reserve([]);
    }, RangeError);
    assert.throws(() => {
        return inv.reserve([{ storageId: 'warehouse', resource: 'wood', amount: 0 }]);
    }, RangeError);
    assert.throws(() => {
        return inv.transfer('warehouse', 'truck', 'wood', 1);
    }, RangeError);
    const token = inv.reserve([{ storageId: 'warehouse', resource: 'wood', amount: 2 }]);

    assert.ok(token);
    assert.throws(() => {
        return inv.commit(token, 'truck');
    }, RangeError);
    assert.equal(inv.amount('warehouse', 'wood'), 5);
    assert.equal(inv.available('warehouse', 'wood'), 3);
    assert.equal(inv.amount('truck', 'wood'), Number.MAX_SAFE_INTEGER);
    assert.equal(inv.release(token), true);
    assert.throws(() => {
        return inv.deposit('truck', 'wood', 1);
    }, RangeError);
});

test('неизвестные хранилища и несуществующие назначения не меняют резерв', () => {
    const inv = setup();

    assert.equal(inv.amount('missing', 'wood'), 0);
    assert.equal(inv.available('missing', 'wood'), 0);
    assert.equal(inv.deposit('missing', 'wood', 2), false);
    assert.equal(
        inv.reserve([{ storageId: 'missing', resource: 'wood', amount: 1 }]),
        undefined,
    );
    inv.deposit('warehouse', 'wood', 2);
    const token = inv.reserve([{ storageId: 'warehouse', resource: 'wood', amount: 1 }]);

    assert.ok(token);
    assert.equal(inv.commit(token, 'missing'), false);
    assert.equal(inv.available('warehouse', 'wood'), 1);
    assert.equal(inv.release(token), true);
    assert.throws(() => {
        return inv.createStorage('');
    }, TypeError);
});

test('удаляются только пустые хранилища без резервов', () => {
    const inv = setup();

    inv.deposit('warehouse', 'wood', 3);
    const token = inv.reserve([{ storageId: 'warehouse', resource: 'wood', amount: 3 }]);

    assert.ok(token);
    assert.equal(inv.removeStorage('warehouse'), false);
    assert.equal(inv.commit(token, 'truck'), true);
    assert.equal(inv.removeStorage('warehouse'), true);
    assert.equal(inv.removeStorage('warehouse'), false);
    assert.equal(inv.removeStorage('truck'), false);
    assert.equal(inv.transfer('truck', 'workshop', 'wood', 3), true);
    assert.equal(inv.removeStorage('truck'), true);
});

test('перенос нескольких источников в один из них проверяет переполнение до списания', () => {
    const inv = setup();

    inv.deposit('warehouse', 'wood', 3);
    inv.deposit('workshop', 'wood', 2);
    inv.deposit('truck', 'wood', Number.MAX_SAFE_INTEGER);
    const token = inv.reserve([
        { storageId: 'warehouse', resource: 'wood', amount: 3 },
        { storageId: 'workshop', resource: 'wood', amount: 2 },
        { storageId: 'truck', resource: 'wood', amount: 1 },
    ]);

    assert.ok(token);
    assert.throws(() => {
        return inv.commit(token, 'truck');
    }, RangeError);
    assert.equal(inv.amount('warehouse', 'wood'), 3);
    assert.equal(inv.available('warehouse', 'wood'), 0);
    assert.equal(inv.amount('workshop', 'wood'), 2);
    assert.equal(inv.amount('truck', 'wood'), Number.MAX_SAFE_INTEGER);
    assert.equal(inv.commit(token, 'warehouse'), true);
    assert.equal(inv.amount('warehouse', 'wood'), 6);
    assert.equal(inv.amount('workshop', 'wood'), 0);
    assert.equal(inv.amount('truck', 'wood'), Number.MAX_SAFE_INTEGER - 1);
    assert.equal(inv.commit(token), false);
});
