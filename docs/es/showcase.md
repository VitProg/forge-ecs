# Proyectos destacados

## Lots of Cubes

![Lots of Cubes ejecutándose con WebGPU, 1.000 cubos y métricas de CPU](/showcase/lots-of-cubes.jpg)

Lots of Cubes es una demostración 3D para navegador de ForgeECS con un número mayor de entidades. ForgeECS mantiene la simulación: posición, rotación, giro, fase y paleta usan componentes numéricos, y una consulta estable actualiza las columnas de TypedArray en una sola pasada por lotes. La simulación publica una instantánea compacta de transformaciones que el renderizador carga por separado.

PixiJS 3D dibuja geometría real de cubos mediante `BatchedMesh3D`. El proyecto se inspira en el formato habitual de demostraciones de estrés con muchos cubos, mientras que la simulación y los elementos visuales son originales de este proyecto.

### Controles

- Elige un preset de 1.000 o 10.000 cubos, o usa el control de cantidad de 1.000 a 10.000 en pasos de 1.000.
- Pausa o reanuda la simulación.
- Restablece la simulación y la cámara a su estado inicial.
- Ajusta la velocidad de rotación de 0× a 3× en pasos de 0,1.
- Arrastra para orbitar, usa la rueda para acercar o alejar y los gestos táctiles compatibles para orbitar la cámara.

### Qué significan las métricas

El panel muestra la frecuencia de fotogramas y el tiempo de CPU medido para la simulación, la carga de transformaciones y el envío de llamadas de renderizado. No se mide el tiempo de ejecución de la GPU. La etiqueta del backend indica si la aplicación seleccionó WebGPU o WebGL2. Estos tiempos no atribuyen el coste de los fotogramas a la GPU.

### Compatibilidad del navegador

El renderizador es experimental y usa APIs beta de PixiJS 3D. Prefiere WebGPU cuando está disponible y usa WebGL2 como alternativa. La compatibilidad y el rendimiento varían según el navegador, el dispositivo y el backend. Una sesión WebGL2 no representa un resultado de rendimiento de WebGPU.

### Enlaces

- [Abrir demo en vivo](https://forge-ecs.vikbite.eu/demos/cubes/)
- [Espejo en GitHub Pages](https://vitprog.github.io/forge-ecs-cubes/)
- [Ver el repositorio del código fuente](https://github.com/VitProg/forge-ecs-cubes)

## N-body

![Simulación de una galaxia N-body en el navegador con métricas de CPU en directo](/showcase/nbody.jpg)

N-body es una simulación compacta de una galaxia 2D. Usa columnas numéricas de ForgeECS para el estado de los cuerpos y calcula gravedad por pares con suavizado en la CPU. PixiJS dibuja la instantánea con un contenedor de partículas y una textura compartida. El modelo es ilustrativo y no pretende ofrecer precisión astrofísica.

### Controles y métricas

- Elige 256, 512, 1.024 o 2.048 cuerpos.
- Pausa, restablece la galaxia con la misma semilla o cambia la escala temporal de 0× a 3×.
- Arrastra para desplazar la vista y usa la rueda para acercar o alejar.
- El panel muestra frecuencia de fotogramas, CPU de simulación, CPU de actualización del renderizador y CPU de la llamada de renderizado. No se mide el tiempo de ejecución de la GPU.

### Enlaces

- [Abrir demo N-body](https://forge-ecs.vikbite.eu/demos/nbody/)
- [Espejo en GitHub Pages](https://vitprog.github.io/forge-ecs-nbody/)
- [Repositorio del código fuente](https://github.com/VitProg/forge-ecs-nbody)
