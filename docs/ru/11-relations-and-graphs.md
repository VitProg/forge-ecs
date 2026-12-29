# Связи

[Полное руководство](index.md) · API **0.4.0**

Relations описывают направленные связи сущностей, например выбор цели или принадлежность объекту-родителю. Используйте их, когда нужны запросы по обоим концам связи или обход графа, задав явную политику удаления связей при уничтожении цели.

```ts
const parent = relation(); // Single: последующий Link заменяет цель.
const targets = relation({ many: true, onTargetDelete: 'remove' });
const attachedTo = relation({ onTargetDelete: 'destroy-source' });
```

До использования зарегистрируйте через `ecs.types.relation(...)`. `entity.link(def, target)` принимает Entity или EntityGID **текущего мира**, проверяет актуальность цели и возвращает source entity.

`entity.targets(def)` возвращает новый readonly-массив gid. `entity.unlink(def, target)` удаляет конкретную связь, без target — все связи; результат boolean. `ecs.sources(def, target)` возвращает источники через обратный индекс.

Удаление цели с политикой remove снимает ссылки; destroy-source удаляет зависящие source entities. Если целей больше не осталось, presence relation очищается. Проверяйте игровую семантику каскадного удаления заранее. Любая реальная смена ребра инвалидирует query cache, даже если relation-presence остался прежним. Повторный link той же цели ничего не меняет.

## Graph query operators и BFS

```ts
// doc-check: graph-queries
import {
    all,
    createWorld,
    reachableFrom,
    relatedTo,
    relation,
    tag,
    withTarget,
} from '@forge-ecs/core';

const children = relation({ many: true });
const Active = tag();
const ecs = createWorld();

ecs.types.relation(children)
    .tag(Active);
ecs.initialize();

const [root, left, right, leaf] = ecs.newEntities(4);

if (!root || !left || !right || !leaf) {
    throw Error('Missing entities');
}

root.link(children, left)
    .link(children, right);
left.link(children, leaf);
right.link(children, leaf);
leaf.setTag(Active);

if (
    ecs.query(relatedTo(children, leaf))
        .count() !== 2
) {
    throw Error('Direct sources');
}

if (
    ecs.query(withTarget(children, all(Active)))
        .count() !== 2
) {
    throw Error('Target filter');
}

if (
    ecs.query(reachableFrom(children, root))
        .count() !== 3
) {
    throw Error('Transitive dedup');
}

const path = ecs.findPath(children, root, leaf);

if (path.length !== 3 || path[0] !== root || path[2] !== leaf) {
    throw Error('Shortest path');
}

leaf.link(children, root);

// Цикл допустим и не приводит к бесконечной рекурсии.
if (ecs.traverse(children, root).length !== 3 || !ecs.hasPath(children, root, root)) {
    throw Error('Cycle');
}

ecs.dispose();
```

| Query filter                         | Какие entities выбирает                                           |
| ------------------------------------ | ----------------------------------------------------------------- |
| relatedTo(Rel, target)               | Есть прямое исходящее ребро к target                              |
| relatedFrom(Rel, source)             | Есть прямое входящее ребро от source                              |
| reachableTo(Rel, target, options?)   | Существует путь к target                                          |
| reachableFrom(Rel, source, options?) | Достижимы из source                                               |
| withTarget(Rel, ...filters)          | Хотя бы одна непосредственная цель удовлетворяет всем filters     |
| withSource(Rel, ...filters)          | Хотя бы один непосредственный источник удовлетворяет всем filters |

Graph filters можно вкладывать в and/or/not и внутрь соседских withTarget/withSource. Они фильтруют, но не предоставляют data-параметры callback; для них добавьте корневой all. У Reachable options: maxDepth — неотрицательное целое число рёбер, includeStart — разрешить путь длины ноль. По умолчанию depth не ограничен; явно передавать Infinity вместо отсутствующего maxDepth нельзя.

Без includeStart собственная entity всё равно может удовлетворять Reachable, если существует настоящий непустой цикл или self-edge. relatedTo/From учитывают прямую self-связь. Фиксированный endpoint захватывается как gid: после его destroy/reset/load фильтр не начнёт ссылаться на новую entity того же id. Его нужно пересоздать с новым gid. Endpoint-free withTarget/withSource можно повторно использовать после load.

| World graph API                        | Результат                                                          |
| -------------------------------------- | ------------------------------------------------------------------ |
| traverse(Rel, start, options?)         | BFS snapshot уникальных entities, default outgoing, старт исключён |
| descendants(Rel, start, options?)      | traverse по исходящим рёбрам                                       |
| ancestors(Rel, start, options?)        | traverse по входящим рёбрам                                        |
| findPath(Rel, start, target, options?) | Кратчайший путь BFS с обоими endpoints; [] при отсутствии          |
| hasPath(Rel, start, target, options?)  | Есть ли такой путь                                                 |

traverse/findPath принимают direction="outgoing"/"incoming", maxDepth, includeStart. Directions задаются направлением link, а не именем descriptor: для children обычно parent→child, для parent часто child→parent, поэтому названия ancestors/descendants требуют учёта вашей модели рёбер.

traverse по умолчанию не возвращает старт повторно даже через цикл; includeStart добавляет его ровно один раз. findPath(start,start) по умолчанию ищет непустой цикл; includeStart=true разрешает [start]. Кратчайший путь при равной длине выбирается порядком рёбер. BFS итеративен, с visited-набором; глубина графа не расходует стек рекурсии. Traversal API отклоняет stale/foreign endpoints; graph-фильтр со stale gid своего мира даёт пустой результат.

Это обход одного relation descriptor, не полноценный graph query language: произвольные pattern/weighted-path queries, joins с data-предикатами целей и автоматическое клонирование подграфа не реализованы. При большом графе учитывайте O(V+E), память visited и rebuild после изменения рёбер.

---

## Кардинальность и cleanup

| Настройка descriptor-а             | Контракт                                                            |
| ---------------------------------- | ------------------------------------------------------------------- |
| `relation()`                       | Single relation: link новой цели заменяет единственную прежнюю цель |
| `relation({ many: true })`         | Multi relation: хранит несколько уникальных целей одного source     |
| `onTargetDelete: 'remove'`         | Удаляет входящее ребро при уничтожении target                       |
| `onTargetDelete: 'destroy-source'` | Удаляет source, если его target уничтожен                           |

`link` проверяет, что source жив и target принадлежит тому же миру. Передача устаревшего
или foreign target завершается ошибкой. `targets` возвращает новый readonly-массив
неизменяемых GID, поэтому изменения массива вызывающим кодом не влияют на relation.
`sources` возвращает массив текущих wrappers. Повторный link уже имеющегося ребра —
no-op. Удаление последнего ребра снимает relation presence, что влияет на `all(rel)`.

| Метод World    | Сигнатура                                                       | Результат                                             |
| -------------- | --------------------------------------------------------------- | ----------------------------------------------------- |
| `ecs.sources`  | `ecs.sources(def, target): readonly Entity[]`                   | Живые источники прямых входящих рёбер                 |
| `ecs.traverse` | `ecs.traverse(def, start, options?): readonly Entity[]`         | BFS, уникальные сущности, старт исключён по умолчанию |
| `ecs.findPath` | `ecs.findPath(def, start, target, options?): readonly Entity[]` | Кратчайший путь с endpoint-ами либо пустой массив     |
| `ecs.hasPath`  | `ecs.hasPath(def, start, target, options?): boolean`            | Проверка достижимости с теми же options               |

Графовые операции работают по одному descriptor-у, а `direction` задаёт направление
рёбер. Политика удаления target является частью доменной модели: `destroy-source` может
вызвать каскадное удаление и lifecycle cleanup source-компонентов.

[← Компоненты с несколькими записями](10-multi-components.md) · [Оглавление](index.md) · [Ресурсы и зависимости →](12-resources.md)
