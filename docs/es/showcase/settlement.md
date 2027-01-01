---
aside: false
---

# Asentamiento

Pulsa **Play** una vez. Observa el objetivo y las reservas en el panel. Activa el sonido con el botón del altavoz.

Pausa para detener el reloj de la simulación. Durante la pausa, **Un tick** avanza exactamente un paso fijo. Pulsa **Continuar** para reanudar a la velocidad elegida. **Reiniciar** vuelve a crear el mapa con la semilla actual. **Nuevo mundo** elige otra semilla. Introduce y aplica una semilla para repetir un mapa concreto.

Elige **×1**, **×2**, **×5** o **×10** para cambiar la velocidad. La selección se conserva durante la pausa. Un paso manual siempre avanza 50 ms de simulación. Un mundo nuevo empieza en ×1 y la cámara y el renderizado usan el tiempo real de cada fotograma.

La cámara sigue los acontecimientos de forma automática. Arrastra el mapa con el ratón o con un dedo para moverlo. Usa la rueda para cambiar el zoom centrado en el cursor. También puedes hacerlo con un gesto de pinza, un doble toque o un doble clic. El botón de cámara junto al altavoz reanuda el seguimiento automático. La simulación sigue en marcha mientras mueves la cámara.

Haz clic o toca una unidad o un edificio para resaltarlo y ver sus datos. Si la unidad está en movimiento, el mapa muestra el tramo que le queda por recorrer. Para cerrar la ficha y quitar el resaltado, usa el botón del panel, pulsa un punto vacío del mapa o presiona **Esc** con el foco en la demo.

Los edificios terrestres mantienen una celda de separación del agua, incluidos los vecinos diagonales. Las casas usan un sprite residencial propio.

Selecciona una casa para ver la ocupación de sus diez plazas y los residentes con sus funciones.

<NativeDemo demo="settlement" locale="es" />

En la demo, [Jobs](../jobs.md) registra los encargos y las asignaciones de trabajadores. [Inventory](../inventory.md) reserva, consume y transfiere cantidades para entregas y producción. [Grid](../grid.md) aporta la geometría y la ocupación exclusiva de celdas para colocar objetos. El asentamiento define las reglas del terreno y la construcción, y la [búsqueda de rutas](../path-finding.md) explora el grafo de navegación resultante.

El panel lee las secciones de [State](../16-state.md) y responde a eventos de cambio. La pausa detiene el tiempo de simulación, mientras que seleccionar una unidad o un edificio sigue actualizando sus detalles.

Al principio hay ocho trabajadores sin vivienda. El asentamiento construye dos casas con diez plazas cada una. Después del horno, las viviendas tienen prioridad sobre el puente y la armería. Los residentes reciben una plaza en las casas listas, caminan hasta la puerta y entran cuando están libres. Salen cuando se les asigna un trabajo. En una casa habitada con plazas libres nace un residente tras un intervalo determinista de 180–300 segundos de simulación. Los cinco patrulleros se entrenan entre los residentes y conservan su vivienda.

Los costes en madera y piedra, respectivamente, son almacén 7/0, horno 3/1, puente 4/0, cantera 4/1, armería 5/3, cuartel 13/7, cada casa 6/2, puerto 12/5 y barco 24/12. Los trabajadores marcan la obra, llevan una unidad por viaje y construyen tras completar la entrega. El puente abre el paso a la isla oriental.

El puerto ocupa celdas de tierra y agua e incluye un edificio costero y un muelle. Se construye después del cuartel y el barco después del puerto y del entrenamiento de cinco patrulleros. El barco sale del mapa visible, permanece fuera durante 105 segundos de simulación y vuelve al muelle. Selecciona el barco o el puerto para consultar el estado del viaje y los viajes completados.

Talar madera lleva 5 segundos de simulación, extraer piedra 6 y fabricar equipo 8. La construcción dura entre 10 y 24 segundos según el edificio. Cada patrullero tarda 15 segundos en entrenarse. Los desplazamientos y las entregas requieren tiempo adicional.

Cuando un árbol bloquea el paso, [GOAP](../goap.md) modifica el plan para restablecer el suministro. Tras el entrenamiento, los trabajadores siguen abasteciendo el horno y los árboles talados vuelven a crecer con el tiempo.

Abre **Settlement simulation** en la [extensión ForgeECS DevTools](../devtools.md) para inspeccionar trabajadores, encargos y vistas en un único mundo. Cada trabajador visible tiene un `PixiView` en su propia entidad. El panel **Scene** permite enfocar su vista con la cámara.
