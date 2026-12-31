# История изменений

Опубликованные версии пакетов и основные изменения выпусков. Текущие версии взяты из workspace-манифестов. Полные заметки доступны в changelog-файле каждого пакета.

## Core — [@forge-ecs/core](index.md)

Источник: [CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/CHANGELOG.md)

### 0.5.2

- Добавлены ограниченные сканирования сущностей и связей, индикаторы жизненного цикла и опциональные наблюдения за отправкой событий и dispatch состояния для read-only инструментов инспекции.

### 0.5.0

- Декларации систем и features на классах заменены функциональными фабриками и хуками регистрации с привязкой к миру.

### 0.4.1

- Улучшены метаданные опубликованного пакета: добавлены описание на английском и поисковые ключевые слова.

### 0.4.0

- Core опубликован как самостоятельный пакет, отдельно от дополнительных плагинов и исполняемых примеров.
- Дескрипторы состояния получили поддержку конструкторов и фабрик с изолированными экземплярами.

## Дополнительные пакеты

### Crowd — [@forge-ecs/crowd](crowd.md)

Источник: [packages/crowd/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/crowd/CHANGELOG.md)

#### 0.1.0

- Добавлен привязанный к миру resolver толпы с проверкой перемещения sweep-методом, ограничениями коридора и стабильным выбором стороны при разъезде.
- Добавлен опциональный наблюдатель прогресса по точному GID. Он сообщает о длительном отсутствии перемещения, не выбирая способ восстановления.

### ESLint plugin — [@forge-ecs/eslint-plugin](eslint.md)

Источник: [packages/eslint-plugin/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/eslint-plugin/CHANGELOG.md)

#### 0.1.1

- Улучшены метаданные опубликованного пакета: добавлены описание на английском и поисковые ключевые слова.

#### 0.1.0

- Добавлен flat-config плагин для ESLint 10 с правилами для имён дескрипторов, структурных мутаций в стабильных запросах, сброса мира внутри query callback и асинхронных query callback.

### IK — [@forge-ecs/ik](ik.md)

Источник: [packages/ik/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/ik/CHANGELOG.md)

#### 0.1.0

- Добавлена двухмерная цепочка inverse kinematics фиксированного размера с FABRIK-подобным решением с учётом ограничений. Runtime-зависимости от ForgeECS и рендеринга нет.

### Movement — [@forge-ecs/movement](movement.md)

Источник: [packages/movement/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/movement/CHANGELOG.md)

#### 0.1.0

- Добавлены общие числовые 2D-дескрипторы позиции, истории, вращения и скорости, а также опциональные системы свободного движения и ориентации по скорости.

### Path Following — [@forge-ecs/path-following](path-following.md)

Источник: [packages/path-following/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/path-following/CHANGELOG.md)

#### 0.1.1

- Экспортирована функция `advancePath`, позволяющая игровой системе напрямую продвигать одну управляемую маршрутом сущность. Дистанция за вызов ограничивается настроенным для сущности максимумом.

#### 0.1.0

- Добавлены проверенные прямые и круговые маршруты, выборка по дистанции, ECS-компонент следования маршруту, пауза и возобновление, лимиты перемещения, события прибытия и защита от одновременного управления свободным движением.

### Pixi — [@forge-ecs/pixi](pixi.md)

Источник: [packages/pixi/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi/CHANGELOG.md)

#### 0.1.0

- Добавлены принадлежащие сущностям визуальные фабрики PixiJS 8, синхронизация transform и видимости, события выбора указателем и очистка на этапах жизненного цикла.
- Добавлены логическое клонирование визуалов и явная регидратация при загрузке и сохранении. Корни и listeners Pixi остаются runtime-данными.

### Pixi 3D — [@forge-ecs/pixi-3d](pixi-3d.md)

Источник: [packages/pixi-3d/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi-3d/CHANGELOG.md)

#### 0.1.0

- Добавлены типизированные фабрики PixiJS 3D-представлений для `Container3D` и `Mesh3D`, прямые привязки компонентов, преобразование XY в XZ и интерполяция позы.
- Добавлены события выбора по точному GID, очистка корней сущностей, безопасные при клонировании runtime-ссылки и lease батч-слота на сущность.

### Spatial — [@forge-ecs/spatial](spatial.md)

Источник: [packages/spatial/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/spatial/CHANGELOG.md)

#### 0.2.0

- Добавлена пакетная синхронизация из числовых колонок компонентов с сохранением настроенной точности хранения F32 или F64.

#### 0.1.0

- Добавлен типизированный 2D-индекс на равномерной сетке с поиском по радиусу и ближайшего соседа, переиспользуемыми буферами кандидатов и инкрементальным обновлением сущностей.

### Utility AI — [@forge-ecs/utility-ai](utility-ai.md)

Источник: [packages/utility-ai/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/utility-ai/CHANGELOG.md)

#### 0.2.0

- Utility AI согласован с функциональным API Core. Добавлен контекст действия с привязкой к сущности для чтения компонентов агента.

#### 0.1.0

- Добавлены типизированные utility-домены, независимые каналы решений, оценка действий, lifecycle-callback и изолированное изменяемое состояние на каждую активацию агента.

## Исполняемые примеры — [@forge-ecs/examples](examples.md)

Источник: [examples/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/examples/CHANGELOG.md)

### 0.2.0

- Обновлены упакованные исполняемые примеры под функциональные API систем и features Core.

### 0.1.0

- Добавлен самостоятельный пакет `@forge-ecs/examples` и CLI для списка и запуска программ.
