# Сохранение и загрузка

[Полное руководство](index.md) · API **0.5.0**

Snapshots пригодятся, когда приложению нужно сохранить и позже восстановить данные мира с заранее зарегистрированной схемой. World.save возвращает JSON-строку логического snapshot версии 1. World.load принимает её и необязательный callback `(world) => void` для восстановления игровых caches.

```ts
// doc-check: snapshot
import {
    all,
    component,
    createWorld,
    flatCodec,
    numericComponent,
    I32,
} from '@forge-ecs/core';

const Position = component(
    () => {
        return { x: 0, y: 0 };
    },
    {
        stableId: 'position.v1',
        codec: flatCodec({ x: 0, y: 0 }),
    },
);
const Score = numericComponent({ value: I32 }, { stableId: 'score.v1' });

function makeWorld() {
    const w = createWorld();

    w.types.component(Position)
        .component(Score);
    w.initialize();

    return w;
}

const source = makeWorld();
const old = source.newEntity()
    .set(Position, { x: 7, y: 3 })
    .set(Score, { value: 42 });
const json = source.save();
const loaded = makeWorld();

loaded.load(json);

let found = 0;

loaded.query(all(Position, Score))
    .forEachComponents((p, score) => {
        if (p.x !== 7 || score.value !== 42) {
            throw Error('Snapshot');
        }

        found++;
    });

if (found !== 1 || loaded.isAlive(old.gid)) {
    throw Error('World identity');
}

source.dispose();
loaded.dispose();
```

## Что попадает в snapshot

| Данные                             | Условие                                         |
| ---------------------------------- | ----------------------------------------------- |
| entities, id/generation            | Сохраняются живые entities, включая пустые      |
| Components, tags, Multi, relations | Только descriptors с явным stableId             |
| state                              | Зарегистрированные state descriptors с stableId |
| Resources                          | Owned resources с stableId                      |
| event queues/receivers             | Не сохраняются                                  |
| systems/features/подписки          | Не сохраняются и не пересоздаются load          |
| dirty-маски/runtime handles        | Не формат сохранения логических данных          |
| state.resource aliases             | Не дублируются как owned resources              |

Принимающий мир заранее регистрирует схемы. Неизвестные/дублирующиеся IDs и некорректные payload отклоняются. Для state требуется совпадение набора сохраняемых схем. Resources с load-схемой должны уже существовать в принимающем мире.

## flatCodec

`flatCodec(template)` подходит для плоских записей string/number/boolean/null. Он задаёт известную форму и проверяет входной unknown. Вложенные коллекции, unions, runtime handles, EntityGID и классы требуют custom Codec.

Без явного codec обычный component может запомнить плоскую форму ранее созданного значения, но новый пустой мир её ещё не знает. Factory не вызывается только ради изучения схемы. Для надёжного cold-world load задавайте flatCodec/custom codec. numericComponent уже имеет явную схему и default валидирующий codec.

## Собственный Codec

```ts
// doc-check: custom-codec
import { all, component, createWorld } from '@forge-ecs/core';
import type { Codec, EntityGID } from '@forge-ecs/core';

interface FollowData {
    target: EntityGID;
}

const followCodec: Codec<FollowData> = {
    write: (value, context) => {
        return { target: context.encodeGid(value.target) };
    },
    read: (raw, context) => {
        if (typeof raw !== 'object' || raw === null || !('target' in raw)) {
            throw new TypeError('Invalid follow payload');
        }

        return { target: context.decodeGid(raw.target) };
    },
};
const Follow = component<FollowData>(
    () => {
        throw Error('follow требует явного Set с валидной целью');
    },
    { stableId: 'follow.v1', codec: followCodec },
);
const ecs = createWorld();

ecs.types.component(Follow);
ecs.initialize();

const target = ecs.newEntity();

ecs.newEntity()
    .set(Follow, { target: target.gid });

const oldGid = target.gid;

ecs.load(ecs.save());
ecs.query(all(Follow))
    .forEachComponents((follow) => {
        if (!ecs.resolve(follow.target) || ecs.isAlive(oldGid)) {
            throw Error('gid fixup');
        }
    });
ecs.dispose();
```

Codec.write получает typed value и CodecContext, возвращает сериализуемые данные. read получает unknown и обязан проверить форму и вернуть корректное значение. `encodeGid`/`decodeGid` проверяют ссылки и восстанавливают их в epoch принимающего мира; world Symbol напрямую в JSON не переносится.

## Последовательность load

1. Проверка safe point, JSON envelope, схем, IDs/generations, codecs, state/resources.
2. Очистка старых entities и очередей; изменение epoch.
3. Создание wrappers и установка новых данных с lifecycle.
4. Восстановление ресурсов/state с сохранением state instance и alias identity.
5. onRestored state и callback load.

Проверяемая ошибка JSON/codec до очистки сохраняет старые entities. Ошибка lifecycle/restore после начала применения запускает cleanup восстановленных entities; автоматического возврата прежнего мира и атомарного rollback всех state/resources нет. Для внешнего ненадёжного JSON также ограничивайте размер/число entities на уровне приложения.

save, load, reset и dispose выполняйте в **safe point**: вне Query, lifecycle, system callbacks, state dispatch и чтения событий. Например, UI отправляет запрос сохранения, а host после ecs.update вызывает ecs.save. Вызов save из update-системы отклоняется, даже если эта система не запустила Query.

## Схема, codec и границы владения

`stableId` — часть сохраняемой схемы, а не runtime lookup key. Его нужно указывать только там, где конкретный descriptor должен пережить сериализацию. Два descriptor-а с одинаковым stableId в одном мире конфликтуют; принимающий world должен заранее зарегистрировать соответствующие descriptors. Переименование ID является изменением формата и требует миграционного решения на уровне приложения.

Codec реализует `write(value, context)` и `read(raw, context)`. `read` получает `unknown`, поэтому обязан проверять тип объекта, обязательные поля, числовые границы и ссылки. Возвращаемое значение должно быть корректно для runtime component/state. Codec не должен создавать native resource и не может полагаться на то, что JSON пришёл только из доверенного сохранения. Для сущностных ссылок используйте `context.encodeGid` и `context.decodeGid`, чтобы восстановить generation и новый epoch мира.

Validation выполняется до очистки старых entities. Ошибки envelope, unknown stableId и codec сохраняют текущий мир. После этой границы начинается применение: lifecycle hooks, state restore и callback могут бросить исключение, и полный rollback не гарантируется. Поэтому codecs держите чистыми и проверяющими, а native ownership создавайте в обычных lifecycle hooks, которым соответствует cleanup. `onRestored` предназначен для восстановления derived caches, а callback `load` получает готовый world для финальной интеграции.

Snapshot включает только явно сохраняемые logical values. Event queues и receivers, системы, feature instances и runtime handles восстанавливаются не из JSON. Повторно подключайте host integrations при обычном bootstrap нового процесса. При загрузке существующего мира уже зарегистрированные features и системы остаются теми же, а их entity-derived caches следует перестроить после смены epoch.

## Проверка custom codec до применения

```ts
// doc-check: arch-snapshot-codec-validation
import { all, component, createWorld } from '@forge-ecs/core';
import type { Codec } from '@forge-ecs/core';

interface Settings {
    volume: number;
}

const settingsCodec: Codec<Settings> = {
    write(value) {
        return { volume: value.volume };
    },
    read(raw) {
        if (
            typeof raw !== 'object' ||
            raw === null ||
            !('volume' in raw) ||
            typeof raw.volume !== 'number' ||
            !Number.isFinite(raw.volume) ||
            raw.volume < 0 ||
            raw.volume > 1
        ) {
            throw new TypeError('Invalid settings snapshot');
        }

        return { volume: raw.volume };
    },
};
const Settings = component(
    () => {
        return { volume: 0.5 };
    },
    { stableId: 'example.settings.v1', codec: settingsCodec },
);
const ecs = createWorld();

ecs.types.component(Settings);
ecs.initialize();

const entity = ecs.newEntity()
    .set(Settings, { volume: 0.8 });
const validSnapshot = ecs.save();
const invalidSnapshot = validSnapshot.replace('0.8', '4');

try {
    ecs.load(invalidSnapshot);

    throw Error('Invalid codec input must fail');
} catch (error) {
    if (!(error instanceof TypeError)) {
        throw error;
    }
}

if (
    !ecs.isAlive(entity.gid) ||
    ecs.query(all(Settings))
        .one()
        ?.read(Settings).volume !== 0.8
) {
    throw Error('Validation must happen before clearing the current world');
}

ecs.dispose();
```

Пример намеренно меняет scalar внутри JSON и показывает гарантию только для pre-apply validation. Он не утверждает транзакционность lifecycle hooks после начала восстановления. Для реального формата проверяйте каждое поле согласно правилам домена и версионируйте stableId при несовместимых изменениях схемы.

---

[← Подробные изменения состояния](17-detailed-state.md) · [Оглавление](index.md) · [Ошибки, владение и освобождение →](19-errors-and-ownership.md)
