# ForgeECS DevTools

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

Адаптер доступен в [npm](https://www.npmjs.com/package/@forge-ecs/devtools). Для полного набора возможностей используйте `@forge-ecs/core` версии 0.5.2 или новее.

4. Подключите мир по примеру ниже, запустите приложение в development и откройте DevTools страницы (F12 или Ctrl+Shift+I, на macOS Cmd+Option+I). Выберите вкладку **ForgeECS**, при необходимости через меню ».

## Интеграция с Vite

Добавьте этот код в модуль, где создаётся ваш существующий `world`:

```ts
if (import.meta.env.DEV) {
    const { attachDevtools } = await import('@forge-ecs/devtools');
    const connection = attachDevtools({
        enabled: true,
        worlds: [{ world, label: 'Game' }],
    });

    import.meta.hot?.dispose(() => {
        return connection.dispose();
    });
}
```

Этот код подключает существующий мир. Для просмотра значений компонентов добавьте их определения в `descriptors`. Ресурсы, состояния и события регистрируются по необходимости; обёртки систем нужны только для профилирования. До уничтожения или замены мира вызовите `connection.dispose()`. [Необязательная расширенная настройка](devtools-integration.md).

## Регистрация и запись

Задавайте стабильные ID дескрипторов, состояний, ресурсов, событий и систем. ID уникальны внутри каталога. Для ресурса состояния укажите stateId и соответствующий токен resource. Доверенный project задаёт представление, present различает отсутствующий ресурс и undefined, revision(entity) отслеживает изменения индексов Multi. addWorld возвращает регистрацию с dispose.

Явно включайте Events History, State Change Log или Systems profiling. Lease действует 30 секунд, чтение его не продлевает. Native наблюдение показывает стадии send и dispatch, включая отправку без получателей. Оно не отслеживает каждое присваивание. Для старого core recordEvent и captureState дают явные метки приложения и наблюдения. Время систем относится к синхронным вызовам обёрток. instrumentDefinition возвращает фабрику системы core. Для rate-limited системы оборачивайте внутренний callback.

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

**Queries** позволяет составить логические и relation-условия. Run выполняет черновик, Count считает результат порциями. Presets сохраняют ключи типов для сопоставления между сессиями. Ссылки на сущности действуют в исходной сессии и мире.

![Queries в тёмной теме, Preview fixture](/devtools/queries-dark.png)

**Resources** показывает зарегистрированные ресурсы и проекции. **State Explorer** показывает доступные поля состояния, версию и dirty-данные. Observed differences сравнивает видимые значения снимков и может пропустить промежуточные записи.

![State в тёмной теме, Preview fixture](/devtools/state-dark.png)

**State Change Log** показывает ограниченный журнал dispatch при включённой записи. **Events** содержит Channels и History. Включите Start recording перед воспроизведением действия. Native observer видит стадии отправки, включая отправку без получателей.

**Systems** показывает измерения обёрнутых синхронных вызовов. Включите Start profiling. Необёрнутые системы помечены Not instrumented. Измерения не включают асинхронное завершение, рендеринг и polling панели. Calls, mean и max относятся к измеренным вызовам, p95 к сохранённым образцам.

![Systems в светлой теме с пометкой Not instrumented, Preview fixture](/devtools/systems-light.png)

**Settings** задаёт Theme и URL известного прямого iframe. Режим system следует теме DevTools. Дубликаты URL, вложенные frames и workers не поддерживаются. Reset preferences сбрасывает настройки панели.

## Запись и ограничения

Запись Events, State и Systems включается отдельно на 30 секунд. Автоматического продления нет: повторно нажмите **Start recording** или **Start profiling** для продления или новой записи. Чтение журнала и открытая панель не продлевают lease. Pause view останавливает отображение, Clear view очищает локальный список, Stop recording останавливает запись владельца. После закрытия панели запись истекает в пределах оставшегося lease. История до включения записи не восстанавливается. Журналы ограничены 1000 записями и 1 MiB на поток.

Legacy query и чтение связей могут материализовать всю коллекцию до ограничения страницы. Native scans ограничивают посещённые элементы. Структурные изменения инвалидируют курсоры. Handle включает сессию, мир, эпоху и поколение. Not captured обозначает незахваченное значение, Unsupported — неподдерживаемые данные, Unknown — неизвестные метаданные. Проекторы исполняют код приложения, поэтому делайте их короткими и без побочных эффектов. Наблюдение dispatch не фиксирует каждое присваивание полю.

## Диагностика

- No bridge — проверьте development guard, завершение импорта и выбранный frame.
- Нет вкладки — проверьте расширение на chrome://extensions и меню скрытых вкладок.
- Пустые списки — проверьте выбранный мир и явную регистрацию типов.
- Нет истории или timing — включите запись, проверьте доступность native API и обёртки систем.
- Устаревший курсор или сущность — обновите список после структурного изменения.
- Медленные запросы — проверьте предупреждение legacy fallback и сузьте фильтры.

## Обновление и удаление

Скачайте ZIP расширения нового релиза. Закройте DevTools. Обновите адаптер командой `npm install --save-dev @forge-ecs/devtools@latest`. На chrome://extensions загрузите новый каталог или замените файлы в прежнем и нажмите Reload. Затем снова откройте DevTools. Обновление выполняется вручную. Перезапустите приложение. Для удаления нажмите Remove, удалите каталог расширения, уберите интеграцию и выполните npm uninstall --save-dev @forge-ecs/devtools.

Расширение хранит настройки, URL frames и пресеты локально. У него нет сервера, аналитики и телеметрии. См. [политику конфиденциальности](devtools-privacy.md).

Полное руководство доступно в [репозитории DevTools](https://github.com/VitProg/forge-ecs-devtools/blob/main/docs/guide.ru.md). См. также [справочник API](23-api-reference.md), [установку](02-installation.md) и [native API наблюдения](devtools-observation.md).
