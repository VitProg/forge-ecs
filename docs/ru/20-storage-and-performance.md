# Хранилища и память

[Полное руководство](index.md) · API **0.5.0**

В этой главе описано, как текущее хранилище влияет на память и выбор обхода. Она пригодится при выборе объектных или числовых компонентов, работе с разреженными ID и анализе запросов. Измерения и методика приведены в главе 24.

## Object storage

Данные индексируются entity id, presence хранится Uint32 bitmap по каждому типу. Запрос пересекает требуемые маски и вычитает исключаемые. Это не полный archetype storage: стоимость не определяется только количеством matching entities, особенно при построении cache на разреженном мире.

Горячее разрешение registered-типа использует numeric runtime index с проверкой token identity. Map остаётся для регистраций/редких fallback. Внешний доступ по строковым именам компонентов не требуется.

## Numeric storage

Каждое поле имеет TypedArray длиной до capacity id-пространства. Выделение растёт с максимальным используемым id, а не только с количеством сущностей, имеющих этот компонент. На сильно разреженных схемах считайте память. Помимо самих полей есть presence/revision/ссылки views и ECS masks; «2 поля F32 = ровно 8 байт на entity во всём ECS» — неверная оценка.

## Выбор способа обхода

Таблицы текущих измерений, методика и рекомендации собраны в единственном [разделе бенчмарков](24-benchmarks.md). Выбирайте API по необходимому контракту и измеряйте реальную нагрузку приложения.

## Низкоуровневый NumericSlots

Экспортированный NumericSlots — самостоятельное numeric-хранилище без World. Обычной игре достаточно numericComponent/Query.

```ts
// doc-check: numeric-slots
import { I32, NumericSlots } from '@forge-ecs/core';

const slots = new NumericSlots({ value: I32 }, 64);

slots.ensure(3);
slots.set(3, { value: 12 });

const view = slots.get(3);

if (!view) {
    throw Error('Missing numeric row');
}

view.value++;

if (slots.columns.value[3] !== 13 || slots.count !== 1) {
    throw Error('NumericSlots');
}

slots.delete(3);
slots.release();
```

API: `schema`, `columns`, `capacity`, `count`, `has(id)`, `get(id)`, `snapshot(id)`, `validate(value)`, `set(id,value)`, `ensure(id)`, `delete(id)`, `clear()`, `release()`, `keys()`.

get возвращает checked view/undefined; snapshot — plain копию/undefined; validate проверяет запись без установки; set копирует числа в строку; ensure создаёт нули, сохраняя существующую строку. clear сбрасывает presence, release также отдаёт backing buffers. Старые views не оживают после повторного использования. Объект columns стабилен и читает текущие массивы, но ранее извлечённый TypedArray после grow не увеличивается. В NumericSlots нет world guard, gid, ECS-систем и lifecycle descriptor; не используйте его для обхода защиты World.

Это глава о контрактах storage и владении данными. Текущие измерения обходов, profiles и рекомендации по выбору API собраны в единственном [разделе бенчмарков и выбора API](24-benchmarks.md).

---

[← Ошибки, владение и освобождение](19-errors-and-ownership.md) · [Оглавление](index.md) · [Бенчмарки и выбор API →](24-benchmarks.md) · [Рецепты](21-recipes.md)
