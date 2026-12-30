# Публичные API наблюдения и ограниченного чтения

Для подключения панели и примера приложения см. [Chrome DevTools](devtools.md).

Эти API предназначены для внешних read-only инструментов и не зависят от Chrome, wire-протокола или пакета DevTools. Они доступны в исходной ветке с интеграцией DevTools; наличие в опубликованном npm-пакете нужно проверять отдельно.

- `world.scanEntities({ cursor, limit, maxVisited })` возвращает собственную ограниченную страницу живых Entity, native cursor, число посещённых slots и structural version. Cursor другого мира/версии отклоняется. Передавайте native cursor неизменённым; он не является JSON DTO.
- `world.scanRelations(definition, entity, options)` ограничивает чтение исходящих/входящих связей без копирования всей adjacency list. Cursor непрозрачный и одноразовый, привязан к миру, relation, endpoint, direction и structural version. После изменения структуры начинать новый проход.
- `world.entityEpoch` и `world.isDisposed` дают lifecycle metadata без доступа к private storage.
- `world.events.observe(callback)` наблюдает стадии `before`, `completed`, `failed` реального send и возвращает idempotent unsubscribe. Наблюдатель не является receiver, не удерживает очередь и не делает payload собственным.
- `world.state.observeDispatch(callback)` сообщает `before-send`, `committed`, `rolledback` с descriptor/handle/captured dirty mask/version. Пакеты захватываются до отправки; новые dirty изменения и rollback сохраняют прежнюю семантику. Пакет, откатившийся до своей отправки, может не иметь стадии `before-send`.

Наблюдатели должны читать данные без мутаций и выполнять ограниченную работу. Ошибки callback изолированы; вложенные диагностические уведомления подавляются, чтобы не получить рекурсивный поток. Значения native callbacks — живые ссылки для синхронного чтения; внешний инструмент обязан создать собственный ограниченный snapshot и не удерживать gameplay payload.

Без подключённых наблюдателей send/dispatch не создают диагностические записи. Optional observer primitives всё же добавляют небольшой код/проверку и registry в core; абсолютная нулевая стоимость не обещается. В production приложении DevTools adapter и sinks не подключаются. При teardown нужно вызвать unsubscribe; dispose ядра также очищает registry наблюдателей.

Dispatch history не равна истории всех присваиваний. `mutable()` без marking может изменить значения без нового dirty/version, а Completed event send не означает, что все получатели уже обработали событие.
