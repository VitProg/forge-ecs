# Guía de ForgeECS DevTools

[Historial de cambios](changelog/devtools.md) · [Historial del adaptador Pixi](changelog/devtools-pixi.md)

El panel de Chrome inspecciona mundos ForgeECS registrados explícitamente. Es de solo lectura y funciona con el adaptador de desarrollo en la página.

## Inspección de Pixi

Instala el adaptador opcional de Pixi junto con DevTools. Detecta los contextos de renderizado 2D y 3D del mundo. La pestaña **Scene** muestra vistas y posiciones del lote.

```sh
npm install --save-dev @forge-ecs/devtools @forge-ecs/devtools-pixi
```

Usa esta conexión en lugar de la conexión del adaptador del paso 3. Evita conectar el mismo mundo dos veces.

```ts
if (import.meta.env.DEV) {
    const { attachDevtools } = await import('@forge-ecs/devtools-pixi');
    const connection = attachDevtools(world);

    import.meta.hot?.dispose(() => {
        connection.dispose();
    });
}
```

[Pixi 2D](pixi.md) · [Pixi 3D](pixi-3d.md) · [Guía completa](https://github.com/VitProg/forge-ecs-devtools/blob/main/packages/devtools-pixi/README.es.md)

## Instalación

1. Descarga `forge-ecs-devtools-chrome.zip` desde **Assets** de [GitHub Releases](https://github.com/VitProg/forge-ecs-devtools/releases). No elijas el archivo Source code.
2. Extrae el ZIP en una carpeta permanente. Localiza la carpeta que contiene directamente `manifest.json`, `devtools.html`, `panel.html`, `assets` e `icons`. No selecciones el ZIP ni la carpeta superior. Mantén esa carpeta en su ubicación mientras la extensión esté instalada.
3. Abre `chrome://extensions` en Chrome y activa **Developer mode**.
4. Pulsa **Load unpacked** y selecciona la carpeta que contiene `manifest.json`. Chrome conservará la referencia a esa carpeta. Comprueba que aparece ForgeECS DevTools sin errores. Si la organización bloquea Developer mode, consulta al administrador.
5. Instala el adaptador desde npm: `npm install --save-dev @forge-ecs/devtools`.
6. Registra el mundo como se explica en la sección siguiente. Arranca la aplicación en desarrollo, abre DevTools de la página y elige **ForgeECS**. Si no aparece, revisa el menú » y vuelve a abrir DevTools. Selecciona Main frame y después World. Auto controla el intervalo de actualización y Off permite actualizar manualmente.

La extensión se instala gratis desde GitHub y el adaptador está en [npm](https://www.npmjs.com/package/@forge-ecs/devtools). Para todas las funciones, utiliza `@forge-ecs/core` 0.5.3 o posterior.

## Integración y ciclo de vida

Añade este código al módulo que crea el `world` existente.

```ts
if (import.meta.env.DEV) {
    const { attachDevtools } = await import('@forge-ecs/devtools');
    const connection = attachDevtools(world);

    import.meta.hot?.dispose(() => {
        connection.dispose();
    });
}
```

Este código conecta el mundo existente. Con core 0.5.3, el adaptador descubre componentes, etiquetas, relaciones, recursos, estados, eventos y sistemas registrados. Los nombres y descripciones opcionales aparecen en el catálogo. Libera la conexión antes de sustituir o destruir el mundo. [Configuración avanzada](devtools-integration.md).

## Catálogo y captura

Puedes indicar nombres y descripciones al definir descriptores y sistemas. Las opciones adicionales permiten elegir identificadores, etiquetas y proyectores. Para asociar un recurso de estado usa `stateId`. Consulta la [referencia de integración](devtools-integration.md).

Activa Events History, State Change Log o Systems profiling antes de reproducir la acción. La captura dura 30 segundos y se renueva manualmente. La observación cubre envíos, dispatch y llamadas síncronas de sistemas. El historial de dispatch no registra cada asignación.

En producción, elimina el import y el registro mediante una constante de compilación. En esbuild o webpack define una bandera literal según el modo. Comprueba los chunks, mapas y el grafo emitidos. En SSR accede a window solo en el cliente.

## Pantallas

### Worlds / Stats

Selecciona un mundo en la barra superior. Revisa sus estadísticas y tipos registrados. **Find entities** abre la búsqueda de entidades para el tipo elegido.

### Entities

![Entidades en tema oscuro](/devtools/entities-dark.png)

Combina **All**, **None** y **Any** para exigir, excluir o aceptar alguno de los tipos. **Add component**, **Add tag** y **Add relation** abren selectores con búsqueda. Escribe parte del nombre, elige el resultado y elimina la condición si ya no la necesitas. Los tipos seleccionados se muestran aparte.

Las columnas cambian la presentación y no la pertenencia al resultado. Selecciona una entidad para inspeccionarla, fíjala o vuelve a selecciones anteriores. La selección puede quedar fuera del filtro. Las secciones Numeric, Multi y Relations permiten explorar valores, entradas y vecinos. El grafo limita profundidad, nodos y aristas. Los índices Multi pueden cambiar al editar entradas.

### Scene

Selecciona un renderer de Pixi para explorar sus objetos e instancias de lote.
**Pick on canvas** selecciona un objeto; su enlace abre la entidad ECS. Los objetos
3D compatibles muestran un contorno y un halo suave que respetan la oclusión.
Los demás conservan el resaltado de límites.

![Contorno 3D parcialmente oculto por otro objeto](/devtools/pixi-outline.png)

**Raw data** muestra JSON resaltado. Despliega objetos y matrices o utiliza
**Expand all**, **Collapse all** y **Copy JSON**. Las rutas abiertas se conservan
durante la actualización del objeto seleccionado. El pie muestra **Live** durante
la actualización automática; su ayuda indica la hora de la última captura.

### Queries

![Consultas en tema oscuro](/devtools/queries-dark.png)

Construye condiciones lógicas y de relaciones con los selectores buscables. **Run query** ejecuta el borrador actual y **Count** cuenta por páginas con un presupuesto de trabajo. Guarda consultas como presets con **Save preset**. **Export draft** e **Import JSON** permiten transferir el borrador. Revisa los tipos sin resolver al reutilizarlas en otra sesión. Las referencias a entidades pertenecen a su sesión y mundo originales.

### Resources y State

**Resources** muestra los recursos registrados. **State** permite inspeccionar datos de estado y comparar observaciones sucesivas.

![Estado en tema oscuro](/devtools/state-dark.png)

Las diferencias observadas cubren rutas escalares visibles entre capturas. Pueden faltar cambios intermedios. **State Change Log** muestra lotes de dispatch capturados cuando hay observación nativa, o registros de la aplicación con su procedencia. No representa cada asignación de campo.

### Events

Consulta los canales y abre **History** para ver registros capturados. Inicia la grabación antes de la acción que quieres estudiar. Los envíos anteriores no se recuperan. Revisa el resultado y la procedencia de cada registro.

### Systems

![Sistemas en tema claro](/devtools/systems-light.png)

Pulsa **Start profiling** para medir las ejecuciones síncronas. Core 0.5.3 ofrece observación nativa de las ejecuciones. Los nombres y descripciones aparecen si se indican. La medición excluye la finalización asíncrona y el polling del panel.

### Settings

Settings permite ajustar densidad, límites de página, precisión y preferencias de sección. Cambia **Theme** entre `system`, `light` y `dark`. El modo system sigue la apariencia de DevTools. Settings permite elegir una URL exacta de iframe directo conocido. Las URL duplicadas o no verificadas se rechazan. **Reset preferences** restablece preferencias locales del panel.

## Captura y límites

La captura es opcional por mundo y flujo. La concesión dura 30 segundos y no se renueva automáticamente. Pulsa **Start recording** o **Start profiling** otra vez para renovarla o reiniciar la captura. Leer el historial o mantener el panel abierto no amplía el plazo. Tras cerrar el panel, la captura vence dentro del plazo restante. El panel no tiene backend ni telemetría. Las preferencias y presets se guardan localmente. Las acciones de copia y exportación requieren intervención del usuario. **Pause** detiene la actualización de la vista, **Clear view** limpia la lista local y **Stop** termina la captura propiedad del panel. Una segunda conexión no puede tomar una captura ocupada.

Los diarios de eventos y estado admiten hasta 1000 registros y 1 MiB por flujo. La vista previa de un registro se limita a 2 KiB. Las pérdidas se indican mediante gaps. Las respuestas tienen un límite de 128 KiB UTF-8. Reduce la página o selecciona una sección si se supera. Las páginas y cursores pueden invalidarse cuando cambia la estructura del mundo. La identidad incluye sesión, mundo, época y generación.

El tamaño de página por sí solo no garantiza un límite de CPU. Los escaneos nativos limitan el trabajo. La ruta antigua puede materializar consultas o listas de relaciones completas y muestra advertencias de coste. Los valores truncados, desconocidos o no capturados aparecen indicados. La lectura evita getters y `toJSON`, aunque proyectores y traps de proxy pueden ejecutar código. No habilites la integración en producción.

Consulta la [política de privacidad](https://github.com/VitProg/forge-ecs-devtools/blob/main/docs/privacy.es.md) para conocer los datos almacenados y las acciones de copia.

## Problemas frecuentes

- **No bridge** — comprueba el modo desarrollo, el import, el registro y la consola de la página. Verifica que inspeccionas el frame correcto.
- **No aparece ForgeECS** — comprueba que la extensión está habilitada y cargada desde la carpeta correcta. Reabre DevTools.
- **Datos ausentes** — comprueba que los tipos estén registrados en el mundo. Revisa las capacidades del core y activa la captura antes de reproducir la acción.
- **Cursor inválido** — vuelve a la primera página. Los cambios estructurales invalidan cursores.
- **Frame no disponible** — comprueba la URL exacta y que sea única entre los frames directos. Los frames anidados y workers no están soportados.
- **UI antigua** — verifica la carpeta cargada, pulsa **Reload** y reabre DevTools. Compara los artefactos con las notas de la versión.
- **Sin mundos o tipos** — comprueba el registro y que no se haya liberado.
- **Panel lento** — reduce filtros, páginas y frecuencia de captura. Revisa las advertencias de materialización y evita proyectores costosos.

## Actualización y desinstalación

Descarga el ZIP y el tarball de la misma versión. Cierra DevTools, sustituye los archivos en la carpeta original de la extensión y pulsa **Reload** en `chrome://extensions`. Instala el nuevo tarball en la aplicación, reinicia el servidor de desarrollo y reabre DevTools. También puedes eliminar la extensión y cargar otra carpeta, aunque las preferencias locales pueden restablecerse. Las actualizaciones son manuales.

Para desinstalar, pulsa **Remove** en `chrome://extensions`. Retira la integración y ejecuta `npm uninstall --save-dev @forge-ecs/devtools` si ya no necesitas el adaptador. Puedes borrar la carpeta extraída después de eliminar la extensión.

## Referencias

[Repositorio de DevTools](https://github.com/VitProg/forge-ecs-devtools) · [Referencia API](23-api-reference.md)

[Política de privacidad](devtools-privacy.md): preferencias y presets locales, sin backend, analítica ni telemetría.
