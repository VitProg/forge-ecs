# События

[Полное руководство](index.md) · API **0.4.0**

Events передают получателям произошедшие действия: урон, завершённую операцию или запрос обновить интерфейс. Используйте их, когда нескольким независимым receiver нужно отреагировать без прямой связи с отправителем. Для сохраняющихся значений подходит state.

```ts
// doc-check: events
import { createWorld, event } from '@forge-ecs/core';

const damage = event<{ amount: number }>();
const ecs = createWorld();

ecs.initialize();

const gameplay = ecs.registerEventReceiver(damage);
const ui = ecs.registerEventReceiver(damage);

ecs.sendEvent(damage, { amount: 10 });

let total = 0;

gameplay.forEach((event) => {
    total += event.value.amount;
});
ui.forEach((event) => {
    total += event.value.amount;
});

if (total !== 20) {
    throw Error('Independent receivers');
}

gameplay.dispose();
ecs.deleteEventReceiver(ui);
ecs.dispose();
```

Receiver имеет независимый cursor; чтение одним не потребляет события для другого. Новый receiver видит только события, отправленные после регистрации. Когда receivers нет, сообщения не накапливаются. Старые записи освобождаются после прочтения всеми заинтересованными receivers; медленный/забытый получатель удерживает очередь.

Конверт `EventRecord<T>` имеет readonly-свойство value, но payload не замораживается глубоко. Без clone он заимствован: изменение исходного объекта после send влияет на содержимое. С clone копия делается один раз при send, не отдельно для каждого receiver. Не мутируйте общий payload в обработчике.

## Границы чтения и ошибки

forEach фиксирует верхнюю границу. Событие, отправленное из handler, не войдёт в уже начатый проход этого receiver; другой receiver, начавший позже, может прочитать его в своём проходе. Это не общий барьер «только следующий кадр».

Текущая запись считается потреблённой до callback. Если handler бросил исключение, она не доставляется этому receiver повторно; непрочитанный хвост остаётся. Рекурсивное чтение того же receiver запрещено. Закрытие receiver из callback прекращает его проход.

`ecs.events.clear()` очищает очереди, сохраняет подписки и сбрасывает cursors; активный старый batch отменяется. `dispose` инвалидирует receivers. Диагностика EventBus: `bufferedEventCount`, `receiverCount`, `isReading`, `isDisposed`; у receiver — `isDisposed`.

Самостоятельный `new EventBus()` экспортирован для отдельного использования; методы registerEventReceiver/sendEvent/deleteEventReceiver/clear/dispose аналогичны world-фасаду. Не передавайте receiver в чужой EventBus.

## Контракт API и типичные применения

- `event<T>(options?)` создаёт descriptor канала. Descriptor — ключ runtime-идентичности, поэтому отправитель и получатель должны импортировать один и тот же объект descriptor, а не создавать каждый свой `event<T>()`.
- `ecs.registerEventReceiver(def)` возвращает отдельный `EventReceiver<T>`. Его `forEach(callback)` передаёт `EventRecord<T>` с `value`, а `dispose()` освобождает только этот cursor. `ecs.deleteEventReceiver(receiver)` дополнительно проверяет, что receiver принадлежит этой шине.
- `ecs.sendEvent(def, value)` добавляет запись только при наличии хотя бы одного receiver. События не являются журналом для будущих подписчиков и не запускают обработчик синхронно.
- `ecs.events.clear()` отменяет накопленную очередь и оставляет receivers активными. `ecs.dispose()` закрывает шину и делает все receivers недействительными.

Событие подходит для разовой команды или уведомления между подсистемами, когда получатели могут появляться независимо. Если значение должно пережить отсутствие подписчиков, храните его в component, resource или state. Если отправителю нужно знать результат обработки, событие не предоставляет ответного канала, используйте обычный вызов сервиса.

Не отправляйте один mutable payload нескольким владельцам и не меняйте его после `sendEvent`. Descriptor может задать `clone`, но это одна копия на отправку, общая для всех receiver-ов. При исключении callback текущая запись уже потреблена этим receiver, поэтому обработчик с побочными эффектами должен быть готов к частичному выполнению.

При чтении receiver захватывает текущие revision и конец очереди. Новые записи не добавляются в текущий проход, а `clear()` меняет revision и прекращает его. Один receiver не может читать себя вложенно. Разные receivers независимы, поэтому синхронизацию между ними определяют их места вызова, а не общий кадр.

## Два независимых потребителя одного descriptor

```ts
// doc-check: arch-independent-event-receivers
import { createWorld, event } from '@forge-ecs/core';

const notice = event<{ text: string }>();
const ecs = createWorld();

ecs.initialize();

const auditReceiver = ecs.registerEventReceiver(notice);
const screenReceiver = ecs.registerEventReceiver(notice);
const audit: string[] = [];
let screenText = '';

ecs.sendEvent(notice, { text: 'ready' });

auditReceiver.forEach((record) => {
    audit.push(record.value.text);
});

screenReceiver.forEach((record) => {
    screenText = record.value.text;
});

if (audit.join(',') !== 'ready' || screenText !== 'ready') {
    throw Error('Receivers must keep independent cursors');
}

auditReceiver.dispose();
screenReceiver.dispose();
ecs.dispose();
```

Оба прохода получают запись, хотя первый уже прочитал её. Отложенная подписка начнёт с текущего конца канала и увидит только следующие отправки. Явно освобождайте receiver при завершении его владельца, иначе его cursor удерживает непрочитанный префикс.

---

[← Ресурсы и зависимости](12-resources.md) · [Оглавление](index.md) · [Системы и порядок выполнения →](14-systems.md)
