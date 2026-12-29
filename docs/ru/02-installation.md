# Установка и запуск

[English](../en/index.md) · [Español](../es/index.md) · [Русский](../ru/index.md)

[Полное руководство](index.md) · API **0.4.0**

ForgeECS — ESM-пакет `forge-ecs` с TypeScript declarations. Он работает в Node.js и в браузерных приложениях со сборщиком. Сам пакет не создаёт окно, рендерер или игровой цикл.

## Установка в приложение

После первой публикации пакета установите его из npm:

```powershell
pnpm add forge-ecs
```

```powershell
npm install forge-ecs
```

Если пакет ещё не опубликован или нужен локальный checkout, сначала соберите пакет и создайте архив:

```powershell
pnpm install --frozen-lockfile
pnpm build
pnpm pack
```

Установите созданный архив, указав его фактический путь:

```powershell
pnpm add ./forge-ecs-0.4.0.tgz
```

В приложении импортируйте пакет из `forge-ecs`. Для Node.js согласуйте `module` и `moduleResolution` с NodeNext. В браузере используйте ESM-сборщик приложения. CommonJS entry point не предоставляется.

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
