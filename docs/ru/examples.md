# Примеры

[История изменений](changelog/examples.md)

Здесь собраны небольшие самостоятельные программы по отдельным возможностям ForgeECS. Крупные браузерные демо доступны в разделе [Большие примеры](showcase.md).

Дополнительные пакеты описаны в разделах [Utility AI](utility-ai.md) и [пространственного индекса](spatial.md) для поиска ближайших точечных сущностей.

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
