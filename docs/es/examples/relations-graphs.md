# Consultas y recorridos de grafos

[← Volver a ejemplos](../examples.md)

## Objetivo

Construye un grafo con una `relation` de varios destinos y usa búsquedas inversas, filtros de destino, alcance y búsqueda en anchura.

## Cómo funciona

1. Registra una relación many con limpieza de referencias entrantes al borrar el target.
2. Crea root, branch y leaf, y conecta las entidades.
3. Comprueba consultas inversas y por target, reachability y ruta mínima; borra leaf y verifica la limpieza.

## Resultado esperado

Comprueba los nodos alcanzables y una ruta más corta, y muestra cómo la eliminación de un destino aplica la política configurada de limpieza de relaciones.

## Ejecutar este ejemplo

`pnpm build`

`node dist/examples/relations-graphs.js`

## Código fuente

[https://github.com/VitProg/forge-ecs/blob/main/examples/relations-graphs.ts](https://github.com/VitProg/forge-ecs/blob/main/examples/relations-graphs.ts)

<details>
<summary>Código completo</summary>

A continuación aparece el código completo.

```typescript
import {
    all,
    component,
    createWorld,
    reachableFrom,
    relation,
    relatedTo,
    withTarget,
} from '../src/index.js';

const Name = component(() => {
    return { value: '' };
});
const Links = relation({ many: true, onTargetDelete: 'remove' });
const ecs = createWorld();

ecs.types.component(Name)
    .relation(Links);
ecs.initialize();
const root = ecs.newEntity()
    .set(Name, { value: 'root' });
const branch = ecs.newEntity()
    .set(Name, { value: 'branch' });
const leaf = ecs.newEntity()
    .set(Name, { value: 'leaf' });

root.link(Links, branch)
    .link(Links, leaf);
branch.link(Links, leaf);

if (
    ecs.query(relatedTo(Links, leaf))
        .count() !== 2
) {
    throw new Error('Reverse edge query failed');
}

if (
    ecs.query(withTarget(Links, all(Name)))
        .count() !== 2
) {
    throw new Error('Target filter failed');
}

if (
    ecs.descendants(Links, root).length !== 2 ||
    ecs.query(reachableFrom(Links, root))
        .count() !== 2
) {
    throw new Error('Graph traversal did not deduplicate reachable nodes');
}

const path = ecs.findPath(Links, root, leaf);

if (path.length !== 2 || !ecs.hasPath(Links, root, leaf)) {
    throw new Error('BFS path failed');
}

leaf.destroy();

if (
    root.targets(Links).length !== 1 ||
    ecs.query(relatedTo(Links, leaf))
        .count() !== 0
) {
    throw new Error('Target cleanup policy failed');
}

ecs.dispose();
console.log('relations-graphs: edges, reverse query, BFS and target cleanup');
```

</details>
