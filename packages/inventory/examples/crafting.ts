import { Inventory } from '@forge-ecs/inventory';

const inventory = new Inventory();

inventory.createStorage('shelf');
inventory.deposit('shelf', 'wood', 4);
inventory.deposit('shelf', 'iron', 2);

const recipe = [
    { storageId: 'shelf', resource: 'wood', amount: 3 },
    { storageId: 'shelf', resource: 'iron', amount: 2 },
];
const token = inventory.reserve(recipe);

if (!token || !inventory.commit(token)) {
    throw new Error('Recipe could not be completed');
}

inventory.deposit('shelf', 'tool', 1);

if (inventory.amount('shelf', 'wood') !== 1) {
    throw new Error('Incorrect wood balance');
}

console.log('Crafted tools:', inventory.amount('shelf', 'tool'));
