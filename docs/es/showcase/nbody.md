# N-body

Explora la adaptación 2D para navegador del ejemplo N-body de Fennecs. Elige 1, 25, 100 o 400 celdas independientes, pausa o restablece la simulación, ajusta la escala temporal y desplaza o amplía la vista.

<script setup lang="ts">
import { defineComponent, h } from 'vue';

const NBodyFrame = defineComponent({
    setup: () => () =>
        h('iframe', {
            src: 'https://forge-ecs.vikbite.eu/demos/nbody/?embed=1',
            title: 'Demo interactiva N-body de ForgeECS',
            loading: 'lazy',
            allowfullscreen: true,
            style: 'display: block; width: 100%; height: clamp(420px, 72vh, 760px); border: 0;',
        }),
});
</script>

<NBodyFrame />

Para inspeccionar el mundo en ejecución con ForgeECS DevTools, añade la URL directa del iframe de la demo en Settings de la extensión y abre después DevTools del navegador. Consulta la [guía de DevTools](../devtools.md).

### Enlaces

- [Abrir la demo a pantalla completa](https://forge-ecs.vikbite.eu/demos/nbody/)
- [Ver el repositorio del código fuente](https://github.com/VitProg/forge-ecs-nbody)
- [Guía N-body de Fennecs](https://github.com/outfox/fennecs/blob/main/doc/examples/NBody.md)
