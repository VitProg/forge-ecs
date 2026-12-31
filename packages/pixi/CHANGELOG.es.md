# Historial de cambios

## 0.2.1

- Se exponen contextos de renderizado y opciones de renderer y focusBounds para DevTools.

## 0.2.0

- Añade una política opcional de selección por tap con umbral de movimiento compartido en píxeles CSS, comprobación del mismo pointer y supresión tras arrastrar, cancelar o soltar fuera del root. Se conserva `pointerdown` como comportamiento predeterminado.
- Añade `PixiSelectionClearRequest` para un objetivo de fondo interactivo configurado explícitamente. El estado de selección sigue siendo responsabilidad de la aplicación.
- Exporta el helper puro de gestos mediante `@forge-ecs/pixi/pointer-selection` para reutilizarlo entre adaptadores.

## 0.1.0

- Añadió fábricas visuales de PixiJS 8 propiedad de las entidades, con sincronización de transformaciones y visibilidad, eventos de selección con el puntero y limpieza al eliminar componentes o entidades, reiniciar o liberar el mundo ([13a025b](https://github.com/VitProg/forge-ecs/commit/13a025b)).
- Añadió clonación visual lógica y rehidratación explícita de guardado y carga. Las raíces y los listeners de Pixi siguen siendo datos de ejecución ([cb948ad](https://github.com/VitProg/forge-ecs/commit/cb948ad), [cb45f53](https://github.com/VitProg/forge-ecs/commit/cb45f53)).
