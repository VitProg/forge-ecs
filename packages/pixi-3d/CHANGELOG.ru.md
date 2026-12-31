# История изменений

## 0.2.0

- Добавлена общая необязательная tap-политика выбора для direct 3D roots. Она проверяет тот же pointer и порог движения в CSS-пикселях, подавляет выбор после drag, cancel или отпускания за пределами root. `pointerdown` по-прежнему используется по умолчанию.
- Добавлено `Pixi3DSelectionClearRequest` для явно заданной интерактивной 3D-цели фона. Состоянием выбора управляет приложение.
- Добавлена зависимость `@forge-ecs/pixi` `^0.2.0` для общего gesture helper `@forge-ecs/pixi/pointer-selection`.

## 0.1.0

- Добавлены типизированные фабрики 3D-представлений PixiJS для `Container3D` и `Mesh3D`, прямые привязки компонентов, преобразование логических координат XY в мировые XZ и интерполяция позы ([1f8d60e](https://github.com/VitProg/forge-ecs/commit/1f8d60e), [cb948ad](https://github.com/VitProg/forge-ecs/commit/cb948ad)).
- Добавлены события выбора по точному GID, очистка корней, принадлежащих сущностям, безопасные при клонировании runtime-ссылки и lease батч-слота для каждой сущности ([cb948ad](https://github.com/VitProg/forge-ecs/commit/cb948ad)).
