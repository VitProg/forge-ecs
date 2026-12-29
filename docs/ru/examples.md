# Примеры

Здесь представлены крупные браузерные демонстрации и небольшие самостоятельные программы по отдельным возможностям ForgeECS.

## Большие примеры

### Lots of Cubes

![Lots of Cubes в WebGPU с 1 000 кубами и метриками CPU](/showcase/lots-of-cubes.jpg)

Интегрированная числовая симуляция ForgeECS передаёт упакованные transform-данные пакетному 3D-рендереру PixiJS. В демо есть управление количеством от 1 000 до 10 000 кубов, пауза и сброс, орбита камеры и CPU-метрики. Время выполнения на GPU не измеряется.

[Открыть live demo](https://forge-ecs.vikbite.eu/demos/cubes/) · [Зеркало GitHub Pages](https://vitprog.github.io/forge-ecs-cubes/) · [Репозиторий исходного кода](https://github.com/VitProg/forge-ecs-cubes) · [Подробнее о проекте](showcase.md)

### N-body

![N-body — симуляция галактики в браузере с текущими метриками CPU](/showcase/nbody.jpg)

Компактная 2D-галактика использует числовые колонки ForgeECS и смягчённые попарные силы, вычисляемые на CPU. Есть детерминированный сброс, пауза и масштаб времени, панорамирование с зумом и метрики только CPU-времени.

[Открыть демо N-body](https://forge-ecs.vikbite.eu/demos/nbody/) · [Зеркало GitHub Pages](https://vitprog.github.io/forge-ecs-nbody/) · [Исходный код](https://github.com/VitProg/forge-ecs-nbody) · [Подробнее о проекте](showcase.md)

## Небольшие исполняемые примеры

## Оглавление

### Основы и данные

- [Миры, сущности и идентичность](examples/basics.md)
- [Объектные и числовые компоненты, tags](examples/components-tags.md)

### Запросы и отношения

- [Фильтры и обход запросов](examples/queries.md)
- [Числовое хранилище и прямые колонки](examples/numeric-columns.md)
- [Пакетные операции, копирование и клонирование](examples/batch-copy.md)
- [Повторяемые записи компонентов](examples/multi.md)
- [Графовые запросы и обходы](examples/relations-graphs.md)

### Логика приложения

- [Небольшая update-система](examples/movement.md)
- [Owned и borrowed ресурсы](examples/resources.md)
- [Независимые получатели событий](examples/events.md)
- [Lifecycle, стадии и расписание](examples/systems.md)
- [Bootstrap features](examples/features.md)

### Состояние, сохранение и безопасность

- [Типизированное состояние и уведомления](examples/state-events.md)
- [Подробные изменения коллекций](examples/detailed-state.md)
- [Очистка при удалении и перезагрузке мира](examples/destruction.md)
- [Стабильные схемы и GID codecs](examples/snapshots.md)
- [Ожидаемые ошибки безопасности](examples/contracts.md)

На каждой странице объяснены цель и ход работы, ожидаемый результат проверок и приведён полный код в свёрнутом блоке.

Запустите все 17 программ командой `pnpm dlx @forge-ecs/examples`. Список доступен через `--list`, а для запуска одного примера укажите его slug, например `queries`.
