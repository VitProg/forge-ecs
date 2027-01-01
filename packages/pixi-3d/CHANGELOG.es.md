# Changelog

## 0.2.2 — 2027-01-01

# Pixi 3D 0.2.2

- Se añade un controlador de resaltado que se crea al inspeccionar mallas e instancias de lote. El contorno cian y sus capas exteriores suaves respetan la profundidad de la escena.
- El controlador está disponible en los contextos y mediante `createPixi3DInspectionHighlight(parent)` para renderizadores propios. Sigue las matrices actuales y libera los recursos de diagnóstico al terminar la inspección.
- Se conservan los materiales y la geometría compartida de la aplicación. Los destinos planos, deformados, billboard, con cizallamiento o transparentes no compatibles mantienen el resaltado de límites.
- Se actualizan las guías de instalación y API en inglés, ruso y español.

## 0.2.1

- Se exponen contextos de renderizado y opciones de renderer y focusBounds para DevTools.
- Las concesiones de slots batch ofrecen `setGeometry(geometry, owner?)` y `readSnapshot(owner?)`. La instantánea copia la matriz local y la visibilidad. La geometría solo se conoce si se estableció mediante la concesión. Una concesión obsoleta o un propietario incorrecto no puede leer ni modificar el slot.

## 0.2.0

- Añade la política compartida opcional de selección por tap para roots 3D directos. Comprueba el mismo pointer y el umbral de movimiento en píxeles CSS, y suprime la selección tras arrastrar, cancelar o soltar fuera del root. `pointerdown` sigue siendo el valor predeterminado.
- Añade `Pixi3DSelectionClearRequest` para un objetivo 3D interactivo de fondo configurado explícitamente. El estado de selección sigue siendo responsabilidad de la aplicación.
- Añade la dependencia `@forge-ecs/pixi` `^0.2.1` para reutilizar `@forge-ecs/pixi/pointer-selection`.

## 0.1.0

- Añadió fábricas tipadas de vistas PixiJS 3D para `Container3D` y `Mesh3D`, enlaces directos a componentes, mapeo lógico de XY a XZ del mundo e interpolación de poses ([1f8d60e](https://github.com/VitProg/forge-ecs/commit/1f8d60e), [cb948ad](https://github.com/VitProg/forge-ecs/commit/cb948ad)).
- Añadió eventos de selección con GID exacto, limpieza de raíces propiedad de entidades, referencias de ejecución seguras al clonar y leases de slots por entidad ([cb948ad](https://github.com/VitProg/forge-ecs/commit/cb948ad)).
