# @forge-ecs/eslint-plugin

[История изменений](CHANGELOG.ru.md)

Правила ESLint для проектов на [ForgeECS](https://github.com/VitProg/forge-ecs). Плагин рассчитан на ESLint 10 с flat config и поддерживает синтаксис JavaScript и TypeScript через parser ESLint.

## Установка

```sh
pnpm add -D eslint @forge-ecs/eslint-plugin
```

В TypeScript-проекте настройте `typescript-eslint` как parser в flat config. Плагин не заменяет parser и проверку типов.

## Flat config

```js
import forgeEcs from '@forge-ecs/eslint-plugin';

export default [forgeEcs.configs.recommended];
```

Preset `recommended` включает четыре правила как ошибки. Сейчас `strict` содержит тот же набор.

- `descriptor-name` требует PascalCase для переменных descriptor-ов, созданных через `component`, `numericComponent` и `tag`, импортированные из `@forge-ecs/core`. Поддерживаются alias-импорты и namespace-import.
- `no-structural-mutation-in-stable-query` находит известные структурные вызовы у entity из callback или распознанного world внутри `forEachStable*`. Изменять поля компонентов разрешено.
- `no-world-reset-in-query` находит `reset`, `load` и `dispose` распознанного world внутри callback query.
- `no-async-query-callback` находит `async` callback у синхронного метода обхода query.

## Ограничения анализа

Плагин проверяет синтаксис и контекст импортов, без полного анализа потока типов. Он распознаёт прямой вызов `createWorld()`, параметры с импортированным типом ForgeECS `World` и простые alias world/query на уровне модуля. Он не доказывает, что произвольные helper-функции, переданные callback, поля классов или alias во вложенной области ссылаются на ForgeECS world/entity. Косвенные мутации могут остаться незамеченными, поэтому runtime-защита стабильных query остаётся основной гарантией. Плагин не пытается доказать, что borrowed query views никогда не выходят за время обхода.
