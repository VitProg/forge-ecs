# Proyectos destacados

## ForgeECS City

![ForgeECS City, una simulación urbana 3D con residentes, autobuses, coches y calles](/showcase/city.png)

ForgeECS City es una simulación urbana 3D interactiva creada con PixiJS 3D. ForgeECS gestiona el estado de residentes y vehículos, el movimiento en pasos fijos, las rutas peatonales, las colas y la capacidad de los autobuses, y los semáforos. Los residentes eligen entre caminar o viajar en autobús, suben por orden FIFO y continúan hasta su destino después de bajar.

### Enlaces

- [Abrir la demo de City](showcase/city.md)
- [Ver el repositorio del código fuente](https://github.com/VitProg/forge-ecs-city)

## Asentamiento

![Asentamiento con cantera y patrulla](/showcase/settlement.png)

El asentamiento construye un puente a la otra isla. Después equipa y entrena a cinco patrulleros. GOAP reorganiza el trabajo cuando un árbol bloquea el paso. Los trabajadores siguen abasteciendo el horno mientras vuelve a crecer el bosque.

[Abrir Asentamiento](showcase/settlement.md)

## Lots of Cubes

![Lots of Cubes ejecutándose con WebGPU, 1.000 cubos y métricas de CPU](/showcase/lots-of-cubes.jpg)

Lots of Cubes es una demostración 3D para navegador de ForgeECS con un número mayor de entidades. ForgeECS mantiene la simulación: posición, rotación, giro, fase y paleta usan componentes numéricos, y una consulta estable actualiza las columnas de TypedArray en una sola pasada por lotes. La simulación publica una instantánea compacta de transformaciones que el renderizador carga por separado.

PixiJS 3D dibuja geometría compartida de cubos, esferas o nudos toroidales mediante `BatchedMesh3D`. El proyecto se inspira en el formato habitual de demostraciones de estrés con muchos cubos, mientras que la simulación y los elementos visuales son originales de este proyecto.

### Controles

- Elige un preset de 1.000, 10.000, 100.000 o 500.000 objetos, o usa el control de cantidad de 1.000 a 500.000 en pasos de 1.000.
- Selecciona cubos, esferas o nudos toroidales.
- Ajusta la separación entre los objetos y su tamaño.
- Pausa o reanuda la simulación.
- Restablece la simulación y la cámara a su estado inicial.
- Ajusta la velocidad de rotación de 0× a 3× en pasos de 0,1.
- Arrastra para orbitar, usa la rueda para acercar o alejar y los gestos táctiles compatibles para orbitar la cámara.

### Qué significan las métricas

El panel muestra la frecuencia de fotogramas y el tiempo de CPU medido para la simulación, la carga de transformaciones y el envío de llamadas de renderizado. No se mide el tiempo de ejecución de la GPU. La etiqueta del backend indica si la aplicación seleccionó WebGPU o WebGL2. Estos tiempos no atribuyen el coste de los fotogramas a la GPU.

### Compatibilidad del navegador

El renderizador es experimental y usa APIs beta de PixiJS 3D. Prefiere WebGPU cuando está disponible y usa WebGL2 como alternativa. La compatibilidad y el rendimiento varían según el navegador, el dispositivo y el backend. Una sesión WebGL2 no representa un resultado de rendimiento de WebGPU.

### Enlaces

- [Abrir la demo de Cubes](showcase/cubes.md)
- [Ver el repositorio del código fuente](https://github.com/VitProg/forge-ecs-cubes)

## N-body

![N-body con 100 celdas, 291 cuerpos activos y métricas de CPU en directo](/showcase/nbody-fennecs.jpg)

N-body es una adaptación 2D para navegador del ejemplo N-body de Fennecs. La escena predeterminada crea 100 celdas independientes. Cada celda tiene cinco posiciones de origen con probabilidades de aparición de 1, 1, 0,5, 0,3 y 0,2. El número real de cuerpos se muestra por separado y depende de la semilla.

Cada celda crea su propio grupo de relaciones `Attractor`, incluida una relación de cada cuerpo consigo mismo. El cálculo de fuerzas omite esa autorrelación y los cuerpos solo interactúan con sus vecinos de la misma celda. Las posiciones locales, masas, velocidades y aceleraciones se almacenan en columnas numéricas de ForgeECS. La simulación sigue la ley de fuerza y la integración semiimplícita de Euler del ejemplo original, incluido el término inward repetido. Al preparar la instantánea de renderizado, se aplica la posición de la celda en la cuadrícula junto con su escala. La física usa pasos fijos y las posiciones se interpolan en una instantánea persistente entre pasos. La interpolación suaviza la presentación sin modificar el modelo físico.

### Controles y métricas

- Elige 1, 25, 100 o 400 celdas. El número real de cuerpos se muestra por separado.
- Pausa o reanuda, restablece el estado inicial con la misma semilla y ajusta la escala temporal de 0× a 3×.
- Arrastra para desplazar la vista y usa la rueda para acercar o alejar.
- El panel muestra frecuencia de fotogramas, CPU de simulación, CPU de actualización del renderizador y CPU de la llamada de renderizado. No se mide el tiempo de ejecución de la GPU.

### Enlaces

- [Abrir la demo de N-body](showcase/nbody.md)
- [Repositorio del código fuente](https://github.com/VitProg/forge-ecs-nbody)
- [Guía N-body de Fennecs](https://github.com/outfox/fennecs/blob/main/doc/examples/NBody.md)
- [Bucle de actualización Godot de Fennecs](https://github.com/outfox/fennecs/blob/main/src/demos/godot/N-Body/NBodyDemo.cs)
- [Inicialización de los cuerpos en Fennecs](https://github.com/outfox/fennecs/blob/main/src/demos/godot/N-Body/StellarBody.cs)
- [Escena SimCell de Fennecs](https://github.com/outfox/fennecs/blob/main/src/demos/godot/N-Body/SimCell.tscn)
