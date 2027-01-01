# Inventory

Резервируйте припасы для ожидающей работы. При получении груза выполните commit, а при отмене до получения освободите резерв.

<!--@include: ../../packages/inventory/README.ru.md{5,}-->

## Примеры

Пример крафта списывает группу ресурсов. Пример груза переносит ресурсы и обрабатывает отмену.

<<< ../../packages/inventory/examples/crafting.ts

<<< ../../packages/inventory/examples/cargo.ts

См. [Jobs](jobs.md) и [Settlement](showcase/settlement.md).
