import {
    Inventory,
    type InventoryRequest,
    type InventoryToken,
} from '@forge-ecs/inventory';

const inventory = new Inventory();
const requests: readonly InventoryRequest[] = [
    { storageId: 'a', resource: 'b', amount: 1 },
];
const token: InventoryToken | undefined = inventory.reserve(requests);

if (token) {
    inventory.commit(token, 'destination');
    inventory.release(token);
}
