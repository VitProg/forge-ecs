# Правила ESLint для ForgeECS

[История изменений](changelog/eslint-plugin.md)

[← Руководство](index.md)

Статические проверки помогают находить некоторые ошибки в коде ForgeECS до запуска программы. @forge-ecs/eslint-plugin поддерживает flat config ESLint 10 и анализирует синтаксис JavaScript и TypeScript. Он дополняет проверки TypeScript и runtime-защиту ForgeECS, но не заменяет их.

## Установка и настройка

```sh
pnpm add -D eslint @forge-ecs/eslint-plugin typescript-eslint
```

```js
import tseslint from 'typescript-eslint';
import forgeEcs from '@forge-ecs/eslint-plugin';

export default [
    {
        files: ['**/*.{ts,tsx}'],
        languageOptions: {
            parser: tseslint.parser,
        },
    },
    forgeEcs.configs.recommended,
];
```

Для JavaScript можно оставить стандартный parser ESLint. Для TypeScript настройте typescript-eslint как parser. Presets recommended и strict включают четыре правила плагина с уровнем ошибки.

## Правила

### `forge-ecs/descriptor-name`

Переменные дескрипторов компонентов и tags пишутся в PascalCase, чтобы визуально отличаться в запросах и коде сущностей. Правило проверяет вызовы `component`, `numericComponent` и `tag`, импортированные из `forge-ecs`, включая импорты с alias и namespace. Проверяется имя переменной, а не строка `name` в настройках дескриптора и не поля данных компонента.

```ts
import { component, tag } from '@forge-ecs/core';

const Position = component(
    () => {
        return { x: 0, y: 0 };
    },
    { name: 'position' },
);
const Selected = tag({ name: 'selected' });

// Будет замечание, потому что имя переменной начинается со строчной буквы.
// eslint-disable-next-line forge-ecs/descriptor-name
const velocity = component(() => {
    return { x: 0, y: 0 };
});
```

### `forge-ecs/no-structural-mutation-in-stable-query`

Callback стабильного запроса защищает активный обход от структурных изменений. Правило находит известные структурные вызовы у параметра-сущности callback-а или распознанного world. Например, `destroy`, `delete`, `set`, `add`, `newEntity` и связанные batch/copy/link-методы. Изменять поля компонента разрешено.

```ts
import { all, component, createWorld } from '@forge-ecs/core';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const ecs = createWorld();
const query = ecs.query(all(Position));

query.forEachStable((entity) => {
    entity.ref(Position).x += 1; // Разрешено. Меняются данные компонента.
    entity.destroy(); // Ошибка. Меняется структура world.
});
```

Вложенный обход только для чтения разрешён. Структурный вызов у внутренней сущности будет отмечен, пока активен внешний стабильный callback.

```ts
query.forEachStable(() => {
    query.forEach((other) => {
        other.read(Position).x; // Разрешено.
        other.destroy(); // Ошибка.
    });
});
```

### `forge-ecs/no-world-reset-in-query`

Сброс, загрузка или освобождение распознанного world внутри query callback может нарушить текущий обход. Выполняйте операцию после завершения callback-а.

```ts
query.forEach((entity) => {
    console.log(entity.id);
    ecs.reset(); // Ошибка.
});

// Сброс после завершения обхода.
ecs.reset();
```

### `forge-ecs/no-async-query-callback`

Обход запросов ForgeECS синхронный. Он не ожидает Promise, который возвращает callback с `async`, поэтому код после `await` может продолжиться уже после завершения обхода.

```ts
query.forEach(async (entity) => {
    await saveEntity(entity); // Ошибка: query не ожидает callback.
});
```

Соберите нужные асинхронной операции значения во время обхода и обработайте их после завершения запроса.

```ts
const entityIds: number[] = [];

query.forEach((entity) => {
    entityIds.push(entity.id);
});

await Promise.all(
    entityIds.map((id) => {
        return saveEntity(id);
    }),
);
```

## Границы анализа

Плагин проверяет синтаксис, импорты и контекст callback-ов. Это не полный анализ потока типов или побочных эффектов. Распознаются прямой вызов `createWorld()`, параметры с импортированным типом ForgeECS `World` и простые alias world/query на уровне модуля. Callback должен быть прямой arrow function или function expression у распознанного query receiver-а.

Обычный `set()` или `delete()` локального объекта не отмечается только из-за совпадения имени метода с ForgeECS API. Проверка структурных изменений ориентируется на распознанные world receivers и параметры сущностей в callback-ах. При этом косвенные мутации в helper-функциях, callback-ах, переданных дальше, полях классов и вложенных alias могут остаться незамеченными. Правило не исправляет имена автоматически и не доказывает, что query view не переживёт обход. Сохраняйте runtime-защиты включёнными и используйте их как последнюю гарантию безопасного обхода.
