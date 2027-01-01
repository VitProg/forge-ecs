import { Inventory } from '@forge-ecs/inventory';

const inventory = new Inventory();

for (const id of ['depot', 'truck', 'receiver']) {
    inventory.createStorage(id);
}

inventory.deposit('depot', 'ore', 12);

const pickup = inventory.reserve([{ storageId: 'depot', resource: 'ore', amount: 5 }]);

if (!pickup || !inventory.commit(pickup, 'truck')) {
    throw new Error('Pickup failed');
}

const delivery = inventory.reserve([{ storageId: 'truck', resource: 'ore', amount: 5 }]);

if (!delivery || !inventory.release(delivery)) {
    throw new Error('Cancellation failed');
}

if (!inventory.transfer('truck', 'depot', 'ore', 5)) {
    throw new Error('Return failed');
}

const retry = inventory.reserve([{ storageId: 'depot', resource: 'ore', amount: 5 }]);

if (!retry || !inventory.commit(retry, 'receiver')) {
    throw new Error('Delivery failed');
}

console.log('Delivered ore:', inventory.amount('receiver', 'ore'));
