---
aside: false
---

# Asentamiento

Pulsa **Play** una vez. Observa el objetivo y las reservas en el panel. Activa el sonido con el botón del altavoz.

Pausa para detener el reloj de la simulación. Durante la pausa, **Un tick** avanza exactamente un paso fijo. Pulsa **Continuar** para reanudar a la velocidad elegida. **Reiniciar** vuelve a crear el mapa con la semilla actual. **Nuevo mundo** elige otra semilla. Introduce y aplica una semilla para repetir un mapa concreto.

Elige **×1**, **×2**, **×5** o **×10** para cambiar la velocidad. La selección se conserva durante la pausa. Un paso manual siempre avanza 50 ms de simulación. Un mundo nuevo empieza en ×1 y la cámara y el renderizado usan el tiempo real de cada fotograma.

La cámara sigue los acontecimientos de forma automática. Arrastra el mapa con el ratón o con un dedo para moverlo. Usa la rueda para cambiar el zoom centrado en el cursor. También puedes hacerlo con un gesto de pinza, un doble toque o un doble clic. El botón de cámara junto al altavoz reanuda el seguimiento automático. La simulación sigue en marcha mientras mueves la cámara.

Haz clic o toca una unidad o un edificio para resaltarlo y ver sus datos. Si la unidad está en movimiento, el mapa muestra el tramo que le queda por recorrer. Para cerrar la ficha y quitar el resaltado, usa el botón del panel, pulsa un punto vacío del mapa o presiona **Esc** con el foco en la demo.

<NativeDemo demo="settlement" locale="es" />

En la demo, [Jobs](../jobs.md) registra los encargos y las asignaciones de trabajadores. [Inventory](../inventory.md) reserva, consume y transfiere cantidades para entregas y producción. [Grid](../grid.md) aporta la geometría y la ocupación exclusiva de celdas para colocar objetos. El asentamiento define las reglas del terreno y la construcción, y la [búsqueda de rutas](../path-finding.md) explora el grafo de navegación resultante.

El panel lee las secciones de [State](../16-state.md) y responde a eventos de cambio. La pausa detiene el tiempo de simulación, mientras que seleccionar una unidad o un edificio sigue actualizando sus detalles.

El asentamiento construye primero un almacén con 10 unidades de madera. Un trabajador se desplaza al lugar y marca la obra antes de que aparezca en el mapa y empiece a recibir materiales. Los trabajadores llevan una unidad por viaje y construyen cuando completan la entrega. El puente cuesta 6 de madera y abre el paso a la isla oriental. Más tarde, el cuartel requiere 20 de madera y 10 de piedra.

Talar madera lleva 5 segundos de simulación, extraer piedra lleva 6 y fabricar un equipo lleva 8. La construcción dura entre 10 y 14 segundos según el edificio. El asentamiento equipa y entrena por separado a cinco patrulleros, con 15 segundos de formación para cada uno. Los desplazamientos y las entregas llevan tiempo adicional.

Cuando un árbol bloquea el paso, [GOAP](../goap.md) cambia el plan para restablecer el suministro. Tras salir el quinto patrullero del cuartel, continúa la producción y la entrega de recursos. El horno consume combustible, los trabajadores lo reponen y los árboles talados vuelven a crecer al cabo de un tiempo. Los colonos sin encargo pasean cerca del almacén y vuelven al trabajo cuando reciben una tarea.

Abre **Settlement simulation** en la [extensión ForgeECS DevTools](../devtools.md) para inspeccionar trabajadores, encargos y vistas en un único mundo. Cada trabajador visible tiene un `PixiView` en su propia entidad. El panel **Scene** permite enfocar su vista con la cámara.
