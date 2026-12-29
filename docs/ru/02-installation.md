# Установка и запуск

[Полное руководство](index.md) · API **0.5.0**

ForgeECS — ESM-пакет `@forge-ecs/core` с TypeScript declarations. Он работает в Node.js и в браузерных приложениях со сборщиком. Сам пакет не создаёт окно, рендерер или игровой цикл.

## Установка в приложение

Установите основной пакет:

```sh
pnpm add @forge-ecs/core
```

```sh
npm install @forge-ecs/core
```

Импортируйте API из `@forge-ecs/core`. Для Node.js задайте `module` и `moduleResolution` как `NodeNext`. В браузере используйте ESM-сборщик приложения. CommonJS entry point не предоставляется.

## Настройки TypeScript приложения

```json
{
    "compilerOptions": {
        "target": "ES2022",
        "module": "NodeNext",
        "moduleResolution": "NodeNext",
        "strict": true,
        "noUncheckedIndexedAccess": true,
        "exactOptionalPropertyTypes": true
    }
}
```

Эти настройки сохраняют проверки формы компонентов и потенциально отсутствующих записей. Для другой среды выбирайте module/moduleResolution по правилам её сборщика; типы API от этого не меняются.

## Среда выполнения

Пакет поддерживает Node.js 22 и новее. Для браузера используйте ESM-сборщик приложения. Подробнее о компонентах и выводе типов рассказано в [разделе descriptors](04-descriptors-and-types.md).

---

[← Основные понятия](01-concepts.md) · [Оглавление](index.md) · [Первый работающий пример →](03-quick-start.md)
