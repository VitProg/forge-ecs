# Registro de cambios

Versiones publicadas y aspectos destacados de cada lanzamiento. Las versiones actuales proceden de los manifiestos del workspace. Consulta el changelog de cada paquete para ver las notas completas.

## Core — [@forge-ecs/core](index.md)

Fuente: [CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/CHANGELOG.md)

### 0.5.2

- Añadió escaneos acotados de entidades y relaciones, indicadores de ciclo de vida y observaciones opcionales de envíos de eventos y dispatch de estado para herramientas de inspección de solo lectura.

### 0.5.0

- Sustituyó las declaraciones de sistemas y features basadas en clases por fábricas funcionales y hooks de registro vinculados al mundo.

### 0.4.1

- Mejoró los metadatos publicados del paquete con una descripción en inglés y palabras clave de descubrimiento.

### 0.4.0

- Publicó Core como paquete independiente, separado de los plugins opcionales y de los ejemplos ejecutables.
- Permitió que los descriptores de estado usen constructores o fábricas, manteniendo aisladas sus instancias.

## Paquetes opcionales

### Crowd — [@forge-ecs/crowd](crowd.md)

Fuente: [packages/crowd/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/crowd/CHANGELOG.md)

#### 0.1.0

- Añadió un resolvedor de multitudes vinculado al mundo, con comprobaciones de movimiento barrido, restricciones de pasillo y decisiones estables sobre el lado de paso.
- Añadió un observador opcional de progreso por GID exacto que informa de la falta sostenida de desplazamiento sin decidir la recuperación.

### Plugin de ESLint — [@forge-ecs/eslint-plugin](eslint.md)

Fuente: [packages/eslint-plugin/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/eslint-plugin/CHANGELOG.md)

#### 0.1.1

- Mejoró los metadatos publicados del paquete con una descripción en inglés y palabras clave de descubrimiento.

#### 0.1.0

- Añadió un plugin de configuración plana para ESLint 10 con reglas sobre nombres de descriptores, mutaciones estructurales en consultas estables, reinicio de mundos dentro de callbacks de consulta y callbacks asíncronos.

### IK — [@forge-ecs/ik](ik.md)

Fuente: [packages/ik/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/ik/CHANGELOG.md)

#### 0.1.0

- Añadió una cadena 2D de cinemática inversa de tamaño fijo con resolución al estilo FABRIK y restricciones, sin dependencia de ForgeECS ni de renderizado en ejecución.

### Movement — [@forge-ecs/movement](movement.md)

Fuente: [packages/movement/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/movement/CHANGELOG.md)

#### 0.1.0

- Añadió descriptores numéricos 2D compartidos para posición, historial, rotación y velocidad, además de sistemas opcionales de movimiento libre y orientación por velocidad.

### Path Following — [@forge-ecs/path-following](path-following.md)

Fuente: [packages/path-following/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/path-following/CHANGELOG.md)

#### 0.1.1

- Exportó `advancePath` para que un sistema de juego pueda avanzar directamente una entidad controlada por ruta. La distancia por llamada queda limitada por el máximo configurado para la entidad.

#### 0.1.0

- Añadió rutas validadas de línea y arco circular, muestreo por distancia, un componente ECS de seguimiento de rutas, pausa y reanudación, límites de movimiento, eventos de llegada y una protección de propiedad frente al movimiento libre.

### Pixi — [@forge-ecs/pixi](pixi.md)

Fuente: [packages/pixi/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi/CHANGELOG.md)

#### 0.2.0

- Añadió selección opcional mediante tap, con comprobación del mismo puntero y del movimiento en píxeles CSS. El arrastre, la cancelación y la liberación fuera del objeto suprimen la selección; `pointerdown` sigue siendo el comportamiento predeterminado.
- Añadió `PixiSelectionClearRequest` para un fondo interactivo configurado explícitamente. La aplicación conserva la propiedad del estado de selección.
- Exportó el helper puro compartido `@forge-ecs/pixi/pointer-selection`.

#### 0.1.0

- Añadió fábricas visuales de PixiJS 8 vinculadas a entidades, sincronización de transformaciones y visibilidad, eventos de selección con el puntero y limpieza del ciclo de vida.
- Añadió clonación visual lógica y rehidratación explícita de guardado y carga, manteniendo las raíces y los listeners de Pixi como datos de ejecución.

### Pixi 3D — [@forge-ecs/pixi-3d](pixi-3d.md)

Fuente: [packages/pixi-3d/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/pixi-3d/CHANGELOG.md)

#### 0.2.0

- Añadió selección opcional mediante tap para raíces 3D directas, con comprobación del mismo puntero y del movimiento en píxeles CSS. El arrastre, la cancelación y la liberación fuera del objeto suprimen la selección; `pointerdown` sigue siendo el comportamiento predeterminado.
- Añadió `Pixi3DSelectionClearRequest` para un fondo 3D interactivo configurado explícitamente. La aplicación conserva la propiedad del estado de selección.
- Reutilizó el helper compartido de `@forge-ecs/pixi` `^0.2.0`.

#### 0.1.0

- Añadió fábricas tipadas de vistas PixiJS 3D para `Container3D` y `Mesh3D`, enlaces directos a componentes, mapeo XY a XZ e interpolación de poses.
- Añadió eventos de selección con GID exacto, limpieza de raíces vinculadas a entidades, referencias de ejecución seguras al clonar y leases de slots por entidad.

### Spatial — [@forge-ecs/spatial](spatial.md)

Fuente: [packages/spatial/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/spatial/CHANGELOG.md)

#### 0.2.0

- Añadió sincronización por lotes desde columnas de componentes numéricos y conserva la precisión configurada F32 o F64.

#### 0.1.0

- Añadió un índice de cuadrícula uniforme 2D tipado con consultas de radio y de vecino más cercano, buffers reutilizables propiedad del llamador y actualizaciones incrementales de entidades.

### Utility AI — [@forge-ecs/utility-ai](utility-ai.md)

Fuente: [packages/utility-ai/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/packages/utility-ai/CHANGELOG.md)

#### 0.2.0

- Adaptó Utility AI a la API funcional de Core y añadió un contexto de acción vinculado a la entidad para leer componentes del agente.

#### 0.1.0

- Añadió dominios de utilidad tipados, canales de decisión independientes, puntuación de acciones, callbacks de ciclo de vida y estado mutable aislado por activación del agente.

## Ejemplos ejecutables — [@forge-ecs/examples](examples.md)

Fuente: [examples/CHANGELOG.md](https://github.com/VitProg/forge-ecs/blob/main/examples/CHANGELOG.md)

### 0.2.0

- Actualizó los ejemplos ejecutables empaquetados para las API funcionales de sistemas y features de Core.

### 0.1.0

- Añadió el paquete independiente `@forge-ecs/examples` y su CLI para enumerar y ejecutar los programas.
