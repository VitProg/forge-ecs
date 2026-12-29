# Almacenamiento y rendimiento

[Guía completa](index.md) · API **0.4.0**

Este capítulo explica cómo el almacenamiento actual afecta a la memoria y a la elección del recorrido. Consúltalo al elegir componentes objeto o numéricos, trabajar con IDs dispersos o analizar una carga que quizá se beneficie de otro modo de consulta. Para mediciones, usa los resultados y la metodología del capítulo 24.

## Almacenamiento Object

Los datos se indexan por entity id, y la presencia se guarda en un bitmap Uint32 para cada tipo. Una consulta intersecta las máscaras obligatorias y resta las excluidas. No es un almacenamiento archetype completo: el coste no depende solo del número de entities coincidentes, sobre todo al construir la caché en un mundo disperso.

La resolución frecuente de tipos registrados usa un índice numérico de runtime y comprueba la identidad del token. Map se conserva para registros y casos fallback poco frecuentes. No se necesitan nombres de componentes como cadenas para el acceso externo.

## Almacenamiento Numeric

Cada campo tiene un TypedArray cuya longitud llega hasta la capacidad del espacio de IDs. La asignación crece según el ID máximo usado, no solo según la cantidad de entidades que tienen ese componente. Ten en cuenta la memoria de esquemas muy dispersos. Además de los campos, hay presence/revision/referencias a vistas y máscaras ECS: «dos campos F32 = exactamente 8 bytes por entity en todo ECS» es una estimación incorrecta.

## Elegir el modo de recorrido

Las tablas de mediciones actuales, la metodología y las recomendaciones están reunidas en el [capítulo de benchmarks](24-benchmarks.md). Elige la API según el contrato que necesites y mide la carga real de la aplicación.

## NumericSlots de bajo nivel

El `NumericSlots` exportado es un almacenamiento numérico independiente, sin World. Para un juego ordinario basta con `numericComponent`/Query.

```ts
// doc-check: numeric-slots
import { I32, NumericSlots } from '@forge-ecs/core';

const slots = new NumericSlots({ value: I32 }, 64);

slots.ensure(3);
slots.set(3, { value: 12 });

const view = slots.get(3);

if (!view) {
    throw Error('Falta la fila numérica');
}

view.value++;

if (slots.columns.value[3] !== 13 || slots.count !== 1) {
    throw Error('NumericSlots');
}

slots.delete(3);
slots.release();
```

API: `schema`, `columns`, `capacity`, `count`, `has(id)`, `get(id)`, `snapshot(id)`, `validate(value)`, `set(id,value)`, `ensure(id)`, `delete(id)`, `clear()`, `release()` y `keys()`.

`get` devuelve una vista checked o `undefined`; `snapshot`, una copia plana o `undefined`; `validate` comprueba un registro sin instalarlo; `set` copia los números a la fila; `ensure` crea ceros y conserva la fila existente. `clear` reinicia la presencia y `release` también devuelve los buffers de respaldo. Las vistas antiguas no reviven al reutilizar un slot. El objeto `columns` es estable y lee los arrays actuales, pero un TypedArray extraído antes del crecimiento no se amplía. NumericSlots no tiene guards de World, gid, sistemas ECS ni descriptors de ciclo de vida; no lo uses para eludir la protección de World.

Este capítulo cubre los contratos del almacenamiento y el ownership de los datos. Las mediciones actuales de recorridos, los profiles y las recomendaciones de API están en el [capítulo de benchmarks y elección de API](24-benchmarks.md).

---

[← Errores, ownership y liberación](19-errors-and-ownership.md) · [Índice](index.md) · [Benchmarks y elección de API →](24-benchmarks.md) · [Recetas](21-recipes.md)
