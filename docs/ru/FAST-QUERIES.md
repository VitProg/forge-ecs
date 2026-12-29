# Быстрые queries и числовые компоненты

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

API версии **0.4.0**. Актуальные результаты, методика и рекомендации: [бенчмарки и выбор API](24-benchmarks.md).

Новые режимы дополняют обычный `Query.forEach`. Типы выводятся из descriptors; строковый lookup, `any` и обязательные приведения типов в игровом коде не нужны.

## Как выбрать режим

| API                                      | Данные callback                        | Структурные изменения внутри                                      |
| ---------------------------------------- | -------------------------------------- | ----------------------------------------------------------------- |
| `forEach(entity => ...)`                 | Entity, обычные ref/read               | Разрешены с snapshot-контрактом                                   |
| `forEachComponents((p, v) => ...)`       | Компоненты из all в порядке объявления | Разрешены; переданные refs действительны до изменения их lifetime |
| `forEachStable(entity => ...)`           | Entity, обычные ref/read               | Запрещены                                                         |
| `forEachStableComponents((p, v) => ...)` | Компоненты напрямую                    | Запрещены                                                         |
| `forEachColumns((ids, p, v) => ...)`     | Matching IDs и TypedArray-колонки      | Запрещены; нужны только numeric-компоненты                        |

Callbacks выполняются синхронно. Для stable/column режимов меняйте поля компонентов прямо в проходе; add/ensure/set/delete/destroy, tags, создание Multi-presence и links выполняйте следующей системой либо после завершения прохода. Даже add существующего компонента считается запрещённым structural-вызовом. Ошибка снимает guard через finally; последующие обычные операции снова разрешены. events, state и resources не являются изменением entity composition и могут использоваться внутри stable-прохода.

## Компоненты без повторных ref

```ts
const Position = component(() => {
    return { x: 0, y: 0 };
});
const Velocity = component(() => {
    return { x: 0, y: 0 };
});
const Dead = tag();

ecs.query(all(Position, Velocity), none(Dead))
    .forEachComponents((position, velocity) => {
        position.x += velocity.x * dt;
        position.y += velocity.y * dt;
    });
```

Параметры содержат только гарантированные components из корневых all и all внутри and. Для нескольких all порядок сохраняется. any/or/not, graph filters, tags/Multi/relations не добавляют data-параметры. Чтобы получить p при or-условии, пишите query(all(P), or(...)), а не прячьте all(P) внутрь необязательной ветки.

Обычные forEach/forEachComponents фиксируют состав кандидатов на начало прохода. Новые и ставшие matching во время прохода сущности не добавляются; удалённые, recycled и переставшие соответствовать фильтру пропускаются. set будущего компонента даёт следующему callback его новое значение. Вложенный проход того же Query получает актуальный состав и не перезаписывает snapshot внешнего.

Переданные component refs описывают данные на входе в callback. После set/delete/destroy не используйте старые refs: обычный объект может стать отсоединённым, numeric ref-view отклоняет stale-доступ. Если требуется гарантированно неизменный lifetime компонентов в течение callback, используйте forEachStableComponents.

## Numeric storage и прямые колонки

```ts
const Position = numericComponent({ x: F32, y: F32 });
const Velocity = numericComponent({ x: F32, y: F32 });

ecs.types.component(Position)
    .component(Velocity);

const entity = ecs.newEntity()
    .set(Position, { x: 10, y: 20 })
    .set(Velocity, { x: 1, y: 0 });

ecs.query(all(Position, Velocity))
    .forEachColumns((ids, position, velocity) => {
        for (const id of ids) {
            position.x[id] = position.x[id] + velocity.x[id] * dt;
            position.y[id] = position.y[id] + velocity.y[id] * dt;
        }
    });
```

F32/F64/I32/U32 задают реальное представление: Float32Array, Float64Array, Int32Array или Uint32Array. Поля record имеют TS-тип number, имена и физические типы колонок выводятся из schema. Runtime-обёртки и проверки на каждый элемент не добавляются.

Произвольный number, entity.id или id+1 не получают эту гарантию: чтение по такому индексу остаётся number | undefined. При явном расширении `const x: Float32Array = position.x` гарантия теряется; используйте вывод `const x = position.x`. Результат subarray также является обычным массивом с другой системой индексов. Доступ ids[i] по обычному числовому i требует проверки наличия; for-of сразу даёт подтверждённый id.

Это не полноценная borrow/region-система. Нельзя смешивать IDs и колонки разных callbacks или сохранять их для будущего кадра; TypeScript не доказывает lifetime и не выявляет все обобщённые indexed-access случаи. Эти ограничения остаются контрактом пользователя, как и для raw buffers.

Обычные Entity.ref/read/set работают и с numeric-компонентами. ref-view создаётся лениво и обращается к актуальным буферам после их роста. После удаления/повторного добавления старый view становится stale. `entity.ensure(position)` добавляет default-нули без обязательного создания ref-view и возвращает ту же Entity для chain.

IDs имеют readonly-интерфейс без set/fill; не изменяйте их через JavaScript или обход типов. IDs и колонки — borrowed buffers только на время callback: не сохраняйте их для последующего кадра и не используйте после await, structural changes, reset/load или dispose. Рост storage может заменить TypedArray. Для долговременной ссылки используйте EntityGID с последующим resolve.

Raw column writes используют обычные TypedArray-семантики: I32/U32 могут преобразовывать значения, F32 округляет их. Они обходят числовую валидацию ref/set; допустимые диапазоны и отсутствие NaN/Infinity в таком цикле обеспечивает система. Режим предназначен для проверенной числовой работы, а не для произвольных вложенных объектов.

## Что сохраняется

В 0.4.0 фильтры all/none/any и and/or/not можно свободно вкладывать; or не дублирует entity. where(predicate) проверяет актуальные поля на каждом проходе, не входит в membership cache и запрещает structural calls на время предиката. count/any/first/one/contains и toArray/entities используют тот же контракт; where с columns дополнительно строит matching IDs каждый проход.

relatedTo/From выбирают прямых соседей фиксированного gid; reachableTo/From — транзитивную достижимость. withTarget/withSource проверяют filters соседей. Смена цели уже существующей relation инвалидирует cache. Endpoint filters не перепривязываются к новому lifetime после load/destroy: создайте их заново с актуальным gid.

Query.add/set/delete/setTag/clone/destroy — структурные batch-операции. Они используют starting snapshot и запрещены внутри stable/columns, в том числе при пустом результате. Все подробности копирования и BFS — в [полном руководстве](index.md).

Все режимы используют один world, descriptors, hooks, поколения и snapshot-формат. Numeric-компоненты сохраняются через typed codec; normal/stable queries можно повторно использовать после reset/load. Shared query-cache инвалидируется при изменении lifetime/composition, а old snapshots не меняются при nested rebuild. Оптимизации не делают старые Entity/gid/ref действительными для повторно использованного слота.

## Итераторы и entity-компонентные callbacks

Для последовательного чтения доступны `query.iterate()` и `for (const entity of
query)`. `query.iterateComponents()` выдаёт readonly tuple `[Entity, ...components]`.
Вызовы `query.forEachEntityComponents((entity, position, velocity) => {})` и
`query.forEachStableEntityComponents(...)` передают те же данные синхронно.

Snapshot итератора фиксируется лениво на первом `next()`. Перед yield проверяются
актуальные фильтры, а значения компонентов читаются заново. Structural guard между
yield отсутствует. `reset` и `load` инвалидируют начатую итерацию, после `dispose`
`next()` завершается ошибкой. Ранний `break` не удерживает guard. Итераторы создают
объекты и tuple, поэтому отдельной performance-оценки для них нет.

```ts
// doc-check: iterators-fast
import { all, component, createWorld } from 'forge-ecs';

const Position = component(() => {
    return { x: 0 };
});
const Velocity = component(() => {
    return { x: 0 };
});
const ecs = createWorld();

ecs.types.component(Position)
    .component(Velocity);
ecs.initialize();

const entity = ecs.newEntity();

entity.set(Position, { x: 0 });
entity.set(Velocity, { x: 1 });

for (const [current, p, v] of ecs.query(all(Position, Velocity))
    .iterateComponents()) {
    p.x += v.x;
}

ecs.dispose();
```
