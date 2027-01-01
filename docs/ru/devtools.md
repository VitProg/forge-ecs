# ForgeECS DevTools

[История изменений](changelog/devtools.md) · [История Pixi-адаптера](changelog/devtools-pixi.md)

ForgeECS DevTools показывает зарегистрированные миры приложения в Chrome DevTools. Для работы нужны расширение Chrome и development-адаптер в приложении. Панель доступна только для чтения.

## Инспекция Pixi

Установите необязательный адаптер Pixi вместе с DevTools. Он обнаруживает контексты рендеринга 2D и 3D в мире. Вкладка **Scene** показывает представления и слоты батча.

```sh
npm install --save-dev @forge-ecs/devtools @forge-ecs/devtools-pixi
```

Используйте это подключение вместо подключения адаптера из шага 3. Не подключайте один мир дважды.

```ts
if (import.meta.env.DEV) {
    const { attachDevtools } = await import('@forge-ecs/devtools-pixi');
    const connection = attachDevtools(world);

    import.meta.hot?.dispose(() => {
        connection.dispose();
    });
}
```

[Pixi 2D](pixi.md) · [Pixi 3D](pixi-3d.md) · [Подробная настройка](https://github.com/VitProg/forge-ecs-devtools/blob/main/packages/devtools-pixi/README.ru.md)

## Установка

1. Скачайте `forge-ecs-devtools-chrome.zip` из Assets [GitHub Releases](https://github.com/VitProg/forge-ecs-devtools/releases). Архив Source code содержит исходники и не подходит для установки расширения.
2. Распакуйте ZIP в постоянную папку. Откройте `chrome://extensions`, включите **Developer mode**, нажмите **Load unpacked** и выберите каталог, непосредственно содержащий `manifest.json`, `devtools.html`, `panel.html`, `assets` и `icons`. Проверьте отсутствие ошибок.
3. Из корня приложения установите адаптер из npm:

```sh
npm install --save-dev @forge-ecs/devtools
```

Адаптер доступен в [npm](https://www.npmjs.com/package/@forge-ecs/devtools). Для полного набора возможностей используйте `@forge-ecs/core` версии 0.5.3 или новее.

4. Подключите мир по примеру ниже, запустите приложение в development и откройте DevTools страницы (F12 или Ctrl+Shift+I, на macOS Cmd+Option+I). Выберите вкладку **ForgeECS**, при необходимости через меню ».

## Интеграция с Vite

Добавьте этот код в модуль, где создаётся ваш существующий `world`:

```ts
if (import.meta.env.DEV) {
    const { attachDevtools } = await import('@forge-ecs/devtools');
    const connection = attachDevtools(world);

    import.meta.hot?.dispose(() => {
        connection.dispose();
    });
}
```

Код подключает существующий мир. С core 0.5.3 адаптер обнаруживает зарегистрированные компоненты, теги, связи, ресурсы, состояния, события и системы. Необязательные имена и описания отображаются в каталоге. До замены или уничтожения мира освободите подключение. [Расширенная настройка](devtools-integration.md).

## Каталог и запись

Имена и описания можно указать при создании дескрипторов и систем. При необходимости задайте собственные ID, подписи и проекторы. Для ссылки ресурса на состояние используйте `stateId`. См. [расширенную настройку](devtools-integration.md).

Включите Events History, State Change Log или Systems profiling перед воспроизведением действия. Запись длится 30 секунд и продлевается вручную. Наблюдение показывает отправки, dispatch и синхронные вызовы систем. Журнал dispatch не отслеживает каждое присваивание полю.

## Production-сборка

Защищайте dynamic import compile-time условием. В esbuild задайте `DEVTOOLS_ENABLED` через define как true для development и false для production. В webpack используйте DefinePlugin с тем же литералом и production mode. Защищайте импорт и регистрацию. Проверяйте все chunks, source maps и граф модулей, а также отсутствие bridge на production-странице. Development и HMR teardown проверяйте отдельно. При SSR обращайтесь к браузерным globals только после запуска клиента.

В отдельном entry-модуле объявите флаг сборки и используйте тот же жизненный цикл подключения и освобождения.

```ts
declare const DEVTOOLS_ENABLED: boolean;

if (DEVTOOLS_ENABLED && typeof window !== 'undefined') {
    // Load and attach the adapter using the lifecycle shown above.
}
```

```sh
npx esbuild src/main.ts --bundle --splitting --format=esm --define:DEVTOOLS_ENABLED=true --outdir=dist-dev
npx esbuild src/main.ts --bundle --splitting --format=esm --define:DEVTOOLS_ENABLED=false --outdir=dist-prod
```

```js
// webpack.config.mjs
import webpack from 'webpack';

export default (_env, argv) => {
    return {
        mode: argv.mode ?? 'production',
        entry: './src/main.ts',
        plugins: [
            new webpack.DefinePlugin({
                DEVTOOLS_ENABLED: JSON.stringify(argv.mode === 'development'),
            }),
        ],
    };
};
```

## Интерфейс Chrome

**Worlds / Stats** показывает зарегистрированные миры и статистику. Выберите мир в верхней строке. **Find entities** открывает список сущностей выбранного типа.

**Entities** поддерживает фильтры All, None, Any, выбор колонок, закрепление и историю. Откройте сущность для просмотра компонентов, Numeric, страниц Multi и Relations. Граф ограничен глубиной и числом узлов. Индекс Multi может измениться при изменении коллекции.

![Entities в тёмной теме, Preview fixture](/devtools/entities-dark.png)

**Scene** показывает объекты и batch-инстансы выбранного Pixi-рендерера.
**Pick on canvas** выбирает объект на сцене, а ссылка на сущность открывает её ECS-инспектор.
Поддерживаемые 3D-объекты выделяются контуром и мягким свечением с учётом перекрытий.
Для остальных объектов остаётся подсветка границ.

![Контур 3D-объекта частично перекрыт другим объектом](/devtools/pixi-outline.png)

**Raw data** показывает JSON с подсветкой. Объекты и массивы можно раскрывать отдельно
или кнопками **Expand all** и **Collapse all**. **Copy JSON** копирует исходные данные.
Раскрытые пути сохраняются при обновлении выбранного объекта. При автообновлении
внизу отображается **Live**, а время последнего снимка доступно в подсказке.

**Queries** позволяет составить логические и relation-условия. Run выполняет черновик, Count считает результат порциями. Presets сохраняют ключи типов для сопоставления между сессиями. Ссылки на сущности действуют в исходной сессии и мире.

![Queries в тёмной теме, Preview fixture](/devtools/queries-dark.png)

**Resources** показывает зарегистрированные ресурсы и проекции. **State Explorer** показывает доступные поля состояния, версию и dirty-данные. Observed differences сравнивает видимые значения снимков и может пропустить промежуточные записи.

![State в тёмной теме, Preview fixture](/devtools/state-dark.png)

**State Change Log** показывает ограниченный журнал dispatch при включённой записи. **Events** содержит Channels и History. Включите Start recording перед воспроизведением действия. Native observer видит стадии отправки, включая отправку без получателей.

Нажмите **Start profiling**, чтобы измерить синхронные вызовы систем. Core 0.5.3 предоставляет наблюдение за выполнением. Имена и описания систем отображаются, если они заданы. Измерения не включают асинхронное завершение и polling панели.

![Systems в светлой теме с пометкой Not instrumented, Preview fixture](/devtools/systems-light.png)

**Settings** задаёт Theme и URL известного прямого iframe. Режим system следует теме DevTools. Дубликаты URL, вложенные frames и workers не поддерживаются. Reset preferences сбрасывает настройки панели.

## Запись и ограничения

Запись Events, State и Systems включается отдельно на 30 секунд. Автоматического продления нет: повторно нажмите **Start recording** или **Start profiling** для продления или новой записи. Чтение журнала и открытая панель не продлевают lease. Pause view останавливает отображение, Clear view очищает локальный список, Stop recording останавливает запись владельца. После закрытия панели запись истекает в пределах оставшегося lease. История до включения записи не восстанавливается. Журналы ограничены 1000 записями и 1 MiB на поток.

Legacy query и чтение связей могут материализовать всю коллекцию до ограничения страницы. Native scans ограничивают посещённые элементы. Структурные изменения инвалидируют курсоры. Handle включает сессию, мир, эпоху и поколение. Not captured обозначает незахваченное значение, Unsupported — неподдерживаемые данные, Unknown — неизвестные метаданные. Проекторы исполняют код приложения, поэтому делайте их короткими и без побочных эффектов. Наблюдение dispatch не фиксирует каждое присваивание полю.

## Диагностика

- No bridge — проверьте development guard, завершение импорта и выбранный frame.
- Нет вкладки — проверьте расширение на chrome://extensions и меню скрытых вкладок.
- Пустые списки — проверьте core 0.5.3, выбранный мир и регистрацию типов в нём.
- Нет истории или timing — включите запись и проверьте, выполнялась ли система.
- Устаревший курсор или сущность — обновите список после структурного изменения.
- Медленные запросы — проверьте предупреждение legacy fallback и сузьте фильтры.

## Обновление и удаление

Скачайте ZIP расширения нового релиза. Закройте DevTools. Обновите адаптер командой `npm install --save-dev @forge-ecs/devtools@latest`. На chrome://extensions загрузите новый каталог или замените файлы в прежнем и нажмите Reload. Затем снова откройте DevTools. Обновление выполняется вручную. Перезапустите приложение. Для удаления нажмите Remove, удалите каталог расширения, уберите интеграцию и выполните npm uninstall --save-dev @forge-ecs/devtools.

Расширение хранит настройки, URL frames и пресеты локально. У него нет сервера, аналитики и телеметрии. См. [политику конфиденциальности](devtools-privacy.md).

Полное руководство доступно в [репозитории DevTools](https://github.com/VitProg/forge-ecs-devtools/blob/main/docs/guide.ru.md). См. также [справочник API](23-api-reference.md), [установку](02-installation.md) и [native API наблюдения](devtools-observation.md).
