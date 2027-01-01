# Cinemática inversa 2D

[Historial de cambios](changelog/ik.md)

`@forge-ecs/ik` es una biblioteca TypeScript independiente para cadenas 2D de tamaño fijo. Incluye un solver de tipo FABRIK con límites articulares y no depende de Forge ECS ni de un motor de renderizado.

## Uso básico

```ts
import { createChain2D } from '@forge-ecs/ik';

const chain = createChain2D({
    base: { x: 0, y: 0 },
    baseDirection: { x: 1, y: 0 },
    segments: [
        { length: 1, minAngle: -Math.PI, maxAngle: Math.PI },
        { length: 1, minAngle: -Math.PI, maxAngle: Math.PI },
    ],
});

const result = chain.solve({ x: 1, y: 1 });
const endEffector = chain.getJoint(chain.jointCount - 1);
```

Se usa un sistema cartesiano con el eje Y positivo hacia arriba. Los ángulos están en radianes y los valores positivos giran en sentido antihorario. `minAngle` y `maxAngle` de cada segmento son relativos a la dirección del segmento anterior. Para el primero, la referencia es `baseDirection`. La configuración se copia al crear la cadena.

`solve(target, options?)` devuelve `reached`, el error del extremo `error` y el número de `iterations`. Solo informa éxito cuando el error medido está dentro de la tolerancia. El número de iteraciones está limitado. Los límites articulares o una meta fuera del alcance pueden impedir alcanzarla. FABRIK con restricciones no garantiza una pose óptima global. `setBase` traslada la pose actual y `resetPose` restaura la pose inicial. `getJoint` y `base` devuelven snapshots nuevos. El solver reutiliza sus buffers internos de coordenadas, mientras que los getters y resultados son snapshots propiedad de quien los recibe.

## Ejemplos

El paquete incluye un ejemplo de Node y un brazo interactivo con Canvas2D. Desde `packages/ik`, ejecuta:

```sh
corepack pnpm run example
corepack pnpm run build
node examples/browser/serve.mjs
```

El servidor del navegador solo escucha en `127.0.0.1:4178`. Abre `http://127.0.0.1:4178/` y arrastra el objetivo con ratón o touch. El ejemplo muestra un brazo de tres segmentos con restricciones y el error actual del extremo.

Código del navegador: [`arm-canvas.ts`](https://github.com/VitProg/forge-ecs/blob/main/packages/ik/examples/browser/arm-canvas.ts).

Consulta el [README del paquete](https://github.com/VitProg/forge-ecs/tree/main/packages/ik) para ver los límites completos de entrada. La licencia es MIT.
