# @forge-ecs/ik

[Historial de cambios](CHANGELOG.es.md)

Una pequeña biblioteca TypeScript para cinemática inversa 2D con cadenas de tamaño fijo y límites angulares. Usa un solver iterativo de tipo FABRIK y no depende en tiempo de ejecución de Forge ECS, PixiJS ni de un motor de renderizado.

## Instalación

```sh
npm install @forge-ecs/ik
```

## Crear y resolver una cadena

```ts
import { createChain2D } from '@forge-ecs/ik';

const arm = createChain2D({
    base: { x: 0, y: 0 },
    baseDirection: { x: 1, y: 0 },
    segments: [
        { length: 1, minAngle: -Math.PI, maxAngle: Math.PI },
        { length: 1, minAngle: -Math.PI, maxAngle: Math.PI },
    ],
});

const result = arm.solve({ x: 1, y: 1 });
const endEffector = arm.getJoint(arm.jointCount - 1);
```

Se usa un sistema cartesiano 2D con el eje Y hacia arriba. Los ángulos están en radianes y los positivos giran en sentido antihorario. Los límites de cada segmento son relativos a la dirección del segmento anterior; el primero es relativo a `baseDirection`. La configuración se copia al crear la cadena.

`solve` devuelve `{ reached, error, iterations }`. `reached` indica que el error medido del extremo está dentro de `tolerance`. El número de iteraciones tiene un límite. La meta puede quedar sin alcanzar por límites articulares o por estar fuera del alcance. El solver no promete una pose globalmente óptima para cualquier cadena restringida. `getJoint` y `base` devuelven copias nuevas de los puntos. El resultado de solve también es un valor nuevo y no cambia con llamadas posteriores. El solver reutiliza sus buffers internos de coordenadas, aunque los getters de snapshots crean objetos.

Los controles opcionales se pasan por llamada como `solve(target, { maxIterations, tolerance })`. Los valores predeterminados son 24 iteraciones y una tolerancia de `1e-4` unidades. Se admiten de 1 a 256 iteraciones. La topología es fija y admite hasta 4096 segmentos. Una pose inválida o no representable produce `RangeError` antes de reemplazar la pose almacenada.

## Ejemplos

Desde este directorio, compila y ejecuta el ejemplo de Node:

```sh
corepack pnpm run example
```

Para probar el ejemplo Canvas2D con ratón y touch, compila el paquete y ejecuta su servidor local:

```sh
corepack pnpm run build
node examples/browser/serve.mjs
```

Abre `http://127.0.0.1:4178/`. El servidor solo escucha en loopback. El canvas muestra un brazo de tres segmentos que sigue el puntero.

## Licencia

MIT. Copyright (c) 2026 VitProg. Consulta [LICENSE](./LICENSE).
