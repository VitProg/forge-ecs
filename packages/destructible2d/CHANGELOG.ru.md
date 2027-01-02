# История изменений

## 0.1.0 — 2027-01-02

- Добавлен backend-neutral staged destruction controller с проверкой точных GID/revision и ограниченными очередями работ.
- Controller объединяет cutters для target, готовит immutable данные carved/split/destroyed фрагментов и меняет регистрации только после подтверждения host apply.
- Через контракт GeometryBackend доступны triangulation, convex pieces и source-local center-of-mass.
