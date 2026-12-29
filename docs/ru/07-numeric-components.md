# Числовые компоненты

[Полное руководство](index.md) · API **0.5.0**

Числовые компоненты подходят для данных фиксированной формы, когда приложению удобен layout TypedArray-колонок. Это обычные ECS-компоненты, доступные через те же API сущностей. numericComponent хранит поля колонками TypedArray, индексированными **Entity.id**. Это выбор storage, а не другой вид сущности:

```ts
const Position = numericComponent({ x: F32, y: F32 });
const Counters = numericComponent({ ticks: U32, score: I32 });
```

| Поле схемы | Тип колонки  | Checked API                                                                 |
| ---------- | ------------ | --------------------------------------------------------------------------- |
| F32        | Float32Array | Конечное число; округляется до float32, переполнение в Infinity отклоняется |
| F64        | Float64Array | Конечное число double precision                                             |
| I32        | Int32Array   | Целое от −2147483648 до 2147483647                                          |
| U32        | Uint32Array  | Целое от 0 до 4294967295                                                    |

На TypeScript-уровне свойства record имеют тип `number`. Имена полей и типы колонок выводятся из схемы. Схема непустая; только числовые поля, без массивов/объектов/строк. Default всех полей — 0. При необходимости другого начального значения вызывайте set.

## Объектный доступ поверх колонок

```ts
// doc-check: numeric-objects
import { all, createWorld, F32, numericComponent } from '@forge-ecs/core';

const Position = numericComponent({ x: F32, y: F32 });
const Velocity = numericComponent({ x: F32, y: F32 });
const ecs = createWorld();

ecs.types.component(Position)
    .component(Velocity);
ecs.initialize();

const ship = ecs.newEntity()
    .ensure(Position)
    .set(Velocity, { x: 10, y: 2 });
const dt = 0.5;

ecs.query(all(Position, Velocity))
    .forEachStableComponents((p, v) => {
        p.x += v.x * dt;
        p.y += v.y * dt;
    });

if (ship.read(Position).x !== 5) {
    throw Error('Numeric object view');
}

ecs.dispose();
```

`ref` и callbacks forEachComponents/forEachStableComponents получают accessor-объекты: getter/setter читает и пишет ячейки колонок. View создаётся лениво при первом запросе и переиспользуется для lifetime компонента. Рост backing arrays не ломает действующий view. delete/set/reset/dispose делают прежний numeric view неактуальным: последующий getter/setter бросает ошибку, повторное использование id его не оживляет.

Checked set сначала проверяет полный record, включая поля и диапазоны. Невалидная запись не должна частично менять строку. Setter `p.x = ...` проверяет конкретное поле; это не транзакция нескольких последовательных присваиваний.

Numeric onDelete получает отдельный plain snapshot удаляемых чисел: прежний ref-view уже инвалидируется. Это позволяет hook прочитать данные без обращения к stale view. Не используйте изменение этого snapshot как способ изменить ECS. OnAdd работает с подготавливаемыми данными до установки в storage; результат снова должен соответствовать числовой схеме.

`ensure` без hooks позволяет создать нулевую строку без материализации object view. `add` возвращает view и поэтому может стоить заметно дороже. Не считать объектный numeric доступ бесплатным: getter/setter и lifetime/range проверки выполняются при обращениях к полям.

## Прямые колонки

```ts
// doc-check: numeric-columns
import { all, createWorld, F32, numericComponent } from '@forge-ecs/core';

const Position = numericComponent({ x: F32, y: F32 });
const Velocity = numericComponent({ x: F32, y: F32 });
const ecs = createWorld();

ecs.types.component(Position)
    .component(Velocity);
ecs.initialize();

const ship = ecs.newEntity()
    .ensure(Position)
    .set(Velocity, { x: 10, y: 2 });
const dt = 0.5;

ecs.query(all(Position, Velocity))
    .forEachColumns((ids, p, v) => {
        const x = p.x;
        const y = p.y;
        const vx = v.x;
        const vy = v.y;

        for (const id of ids) {
            x[id] = x[id] + vx[id] * dt;
            y[id] = y[id] + vy[id] * dt;
        }
    });

if (ship.read(Position).x !== 5) {
    throw Error('Numeric columns');
}

ecs.dispose();
```

При noUncheckedIndexedAccess matching id теперь связан с колонками типами QueryEntityIds/ColumnIndex и QueryNumericColumns. В for-of значение x[id] имеет тип number без `!`: состав и capacity выбранных колонок стабильны на время callback. Это только типы, без новых runtime wrappers, проверок или преобразования чисел.

Сохраняйте вывод `const x = p.x`, чтобы не потерять связь. Явное расширение до Float32Array, создание subarray и произвольный числовой индекс возвращают обычное проверяемое чтение number | undefined. Также ids[i] по произвольному i может отсутствовать; применяйте проверку либо for-of.

Для отдельно объявленного handler можно сохранить generic scope:

```ts
import type { QueryEntityIds, QueryNumericColumns } from '@forge-ecs/core';

function move<Scope>(
    ids: QueryEntityIds<Scope>,
    p: QueryNumericColumns<typeof position.numeric, Scope>,
    v: QueryNumericColumns<typeof velocity.numeric, Scope>,
): void {
    for (const id of ids) {
        p.x[id] += v.x[id] * dt;
    }
}
// ecs.query(all(position, velocity)).forEachColumns(move);
```

Scope и phantom brand не являются runtime-идентификатором или borrow checker. Не смешивайте IDs/колонки разных callbacks и не сохраняйте их для последующего кадра: TypeScript не проверяет lifetime и некоторые обобщённые indexed accesses полностью. Действует контракт заимствованных buffers, описанный ниже.

Колонки могут быть больше matching-списка и содержать слоты других/удалённых сущностей. Обходить нужно **ids**, не `0 .. p.x.length`. Разрешена запись только в соответствующие выбранным сущностям строки, согласно вашим фильтрам и правилам игры.

Callback forEachColumns вызывается один раз на проход, в том числе при пустом matching-списке. Остальные режимы вызывают callback один раз на matching entity.

**IDs и массивы заимствованы только до возврата callback.** Не сохраняйте их в state, closures, promise или следующий кадр. После структурных изменений/grow backing arrays могут замениться. Не вызывайте transfer/detach/resize backing buffers и не меняйте ids через cast. `EntityIds` readonly на этапе компиляции, это не runtime security boundary.

Запись в raw TypedArray имеет обычную JS-семантику: I32 может обрезать дробь и завернуть переполнение, F32 может получить Infinity/NaN. Проверки numeric setter здесь сознательно обходятся. Ответственность за допустимый числовой результат несёт kernel. Сохранение впоследствии может отклонить такие некорректные данные.

## Контракт descriptor и object view

| API                    | Сигнатура                                                       | Назначение и ограничения                                                     |
| ---------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `numericComponent`     | `numericComponent(schema, options?): NumericDef<typeof schema>` | Создаёт обычный component descriptor с непустой фиксированной схемой колонок |
| `entity.ensure`        | `entity.ensure(def): Entity`                                    | Добавляет нулевую строку, если компонента ещё нет                            |
| `entity.set`           | `entity.set(def, record): Entity`                               | Проверяет все ключи/числа до записи и заменяет lifetime компонента           |
| `entity.ref`           | `entity.ref(def): NumericRecord<S>`                             | Возвращает стабильный mutable object view этого lifetime                     |
| `def.numeric`          | `NumericSchema`                                                 | Readonly-схема вида и порядка typed columns                                  |
| `NumericSlots.columns` | `NumericColumns<S>`                                             | Низкоуровневые массивы; запись обходит checked setter                        |

Схема копируется и замораживается при создании descriptor-а. Допустимы `F32`, `F64`,
`I32`, `U32`; значения должны быть конечными. Для signed/unsigned целых проверяются
целочисленность и диапазон. F32 нормализуется через float32 округление. При ошибке
проверки целая строка остаётся прежней. Обычный object view сохраняет ссылку на lifetime
и после удаления/замены становится stale. Это защита object API, но прямые колонки
предоставляют unchecked запись и требуют отдельного соблюдения lifetime-контракта.

---

[← Обычные компоненты](06-components.md) · [Оглавление](index.md) · [Запросы и все режимы обхода →](08-queries.md)
