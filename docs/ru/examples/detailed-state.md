# Подробные изменения коллекций

[← К оглавлению примеров](../examples.md)

## Назначение

Реализует подробный сбор изменений через `StateBase` и `DetailedChangeBatch`, затем отправляет типизированное событие для отделённого batch изменений коллекции.

## Как работает пример

1. Унаследовать state от `StateBase`, собирая изменённые индексы и обновляя revision.
2. Зарегистрировать state и receiver типизированного события.
3. Отметить индексы, получить detached batch, отправить его записи и повторить capture, проверяя, что изменения потреблены.

## Ожидаемый результат

Проверяется содержимое собранных записей и то, что следующий сбор не повторяет уже потреблённые изменения.

## Запуск примера

`pnpm build`

`node dist/examples/detailed-state.js`

## Исходник

[https://github.com/VitProg/forge-ecs/blob/main/examples/detailed-state.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/detailed-state.ts)

<details>
<summary>Полный код</summary>

Полный исходный код приведён ниже.

```typescript
import { createWorld, event, state, StateBase } from '../src/index.js';
import type { DetailedChangeBatch } from '../src/index.js';

const SlotChanged = event<{ index: number }>();

class StoreState extends StateBase<1, { revision: number }> {
    private pending = new Set<number>();

    constructor() {
        super({ revision: 0 }, 1);
    }

    touch(index: number): void {
        this.pending.add(index);
        this.mutable().revision++;
        this.markChanged(1);
    }

    protected override captureDetailedChanges(): DetailedChangeBatch | undefined {
        if (this.pending.size === 0) {
            return undefined;
        }

        const captured = this.pending;

        this.pending = new Set<number>();

        return {
            send: (host) => {
                for (const index of captured) {
                    host.sendEvent(SlotChanged, { index });
                }
            },
            clear: () => {
                captured.clear();
            },
            restore: () => {
                for (const index of captured) {
                    this.pending.add(index);
                }

                captured.clear();
            },
        };
    }
}
const Store = state(() => {
    return new StoreState();
});
const ecs = createWorld();
const store = ecs.state.register(Store);
const changes = ecs.registerEventReceiver(SlotChanged);

ecs.initialize();
store.touch(2);
store.touch(7);
ecs.update(1 / 60);
const indexes: number[] = [];

changes.forEach(({ value }) => {
    return indexes.push(value.index);
});

if (
    indexes.join(',') !== '2,7' ||
    store.read().revision !== 2 ||
    ecs.state.hasChanges()
) {
    throw new Error('Detailed state batch did not dispatch and clear correctly');
}

changes.dispose();
ecs.dispose();
console.log('detailed-state: detached collection changes and typed event dispatch');
```

</details>
