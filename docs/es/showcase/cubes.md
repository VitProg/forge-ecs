# Lots of Cubes

Explora la demostración de estrés 3D de ForgeECS con entre 1.000 y 10.000 cubos animados. Elige un preset, pausa la simulación, ajusta la velocidad de rotación y orbita la cámara. El renderizado usa PixiJS 3D y selecciona WebGPU cuando está disponible, con WebGL2 como alternativa.

<script setup lang="ts">
import { defineComponent, h } from 'vue';

const CubesFrame = defineComponent({
    setup: () => () =>
        h('iframe', {
            src: 'https://forge-ecs.vikbite.eu/demos/cubes/?embed=1',
            title: 'Demo interactiva Lots of Cubes de ForgeECS',
            loading: 'lazy',
            allowfullscreen: true,
            style: 'display: block; width: 100%; height: clamp(420px, 72vh, 760px); border: 0;',
        }),
});
</script>

<CubesFrame />

Para inspeccionar el mundo en ejecución con ForgeECS DevTools, añade la URL directa del iframe de la demo en Settings de la extensión y abre después DevTools del navegador. Consulta la [guía de DevTools](../devtools.md).

### Enlaces

- [Abrir la demo a pantalla completa](https://forge-ecs.vikbite.eu/demos/cubes/)
- [Ver el repositorio del código fuente](https://github.com/VitProg/forge-ecs-cubes)
