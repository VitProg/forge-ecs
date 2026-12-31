# Vistas ECS con Pixi 3D

Conecta entidades ECS con modelos de @pixi/3d. Sirve para ciudades, vehículos y otras escenas 3D: los componentes guardan los datos de juego y Pixi3DView mantiene referencias tipadas a los objetos gráficos.

## DevTools

Instala el inspector opcional con `pnpm add -D @forge-ecs/devtools @forge-ecs/devtools-pixi`. Conéctalo después de crear el mundo en desarrollo. La pestaña Scene permite inspeccionar vistas y posiciones del lote. Las integraciones 2D y 3D se detectan en el mundo.

```ts
if (import.meta.env.DEV) {
    const { attachDevtools } = await import('@forge-ecs/devtools-pixi');
    const connection = attachDevtools(ecs);

    import.meta.hot?.dispose(() => {
        connection.dispose();
    });
}
```

[DevTools](devtools.md) · [@forge-ecs/devtools-pixi](https://github.com/VitProg/forge-ecs-devtools/blob/main/packages/devtools-pixi/README.es.md)

## Instalación

```sh
pnpm add @forge-ecs/core @forge-ecs/pixi-3d pixi.js @pixi/3d
```

## Ejemplo

```ts
import { component, createWorld } from '@forge-ecs/core';
import { Container3D } from '@pixi/3d';
import {
    createPixi3DFeature,
    mapLogicalXYToWorldXZ,
    Pixi3DDynamic,
    Pixi3DVisual,
} from '@forge-ecs/pixi-3d';

const Position = component(() => {
    return { x: 0, y: 0 };
});
const parent = new Container3D();
const ecs = createWorld();

ecs.types.component(Position);
ecs.addFeature(
    createPixi3DFeature({
        parent,
        readPose(entity) {
            return entity.tryGet(Position);
        },
        getAlpha() {
            return 1;
        },
        mapPose: mapLogicalXYToWorldXZ,
    }),
);
ecs.initialize();
const actor = ecs.newEntity()
    .set(Position, { x: 2, y: 3 })
    .setTag(Pixi3DDynamic)
    .set(Pixi3DVisual, {
        create() {
            return new Container3D();
        },
    });

ecs.render(0);
actor.destroy();
ecs.dispose();
```

## Ejemplo para navegador

La demo para navegador muestra movimiento, selección con el puntero, cambio de visibilidad, eliminación de entidades e interpolación de poses. Desde la raíz del workspace, ejecuta `corepack pnpm --filter @forge-ecs/pixi-3d example:browser`. El servidor de desarrollo Vite 8 requiere Node.js 24 y escucha en `http://127.0.0.1:4179`. La entrada del navegador es [`main.ts`](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi-3d/examples/browser/main.ts). Para compilar el ejemplo de navegador para producción, ejecuta `corepack pnpm --filter @forge-ecs/pixi-3d example:browser:build`.

## Selección

De forma predeterminada, las raíces 3D solicitan la selección en `pointerdown`. El gesto opcional de tap en `selection.gesture` requiere el mismo puntero y que el movimiento no supere el umbral en píxeles CSS. El arrastre, la cancelación y la liberación fuera del objeto suprimen la solicitud. El umbral predeterminado es de 5 píxeles CSS.

Configura un fondo 3D interactivo explícito con `selection.backgroundTarget` para emitir `Pixi3DSelectionClearRequest` al tocar ese objeto. `Pixi3DSelectionRequest` contiene el GID exacto de la entidad, que la aplicación puede validar con `ecs.resolve`. Estos eventos solo comunican solicitudes. La aplicación es propietaria del estado de selección y decide cómo aplicarlo o borrarlo.

## Coordenadas y movimiento suave

mapLogicalXYToWorldXZ transforma x/y lógicos al suelo x/z; height determina la altura. yaw es el giro del motor sobre el eje vertical. Use planarAngleToYaw para Rotation.angle: un giro positivo en XY corresponde a yaw negativo cuando el modelo mira hacia +X.

readPreviousPose y getAlpha permiten interpolar la posición y el giro más corto entre ticks. Pixi3DDynamic activa la actualización por fotograma. Los objetos estáticos se sincronizan al crearse y después de markPixi3DDirty; setPixi3DVisible también marca el cambio.

## Propiedad de modelos y batching

Eliminar Pixi3DView libera la instancia y conserva geometrías y materiales compartidos. Las referencias de ejecución no se serializan ni se copian como datos de juego: copie la descripción del modelo y cree otra vista.

BatchedMesh3D utiliza un lease independiente para cada slot. Al eliminar la entidad se libera solo su slot. Una generación antigua no debe ocultar al nuevo propietario ni modificar su matriz; el batch y sus recursos pertenecen a la aplicación.

## Fábricas de modelos independientes

Edificios, árboles, bancos, farolas, paradas, coches y autobuses se desarrollan en Pixi Procedural, una biblioteca separada sin dependencia de ECS. Este adaptador conecta sus modelos con las entidades.

[Pixi Procedural](https://github.com/VitProg/pixi-procedural).
