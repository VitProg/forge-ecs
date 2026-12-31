# ForgeECS City

Explora una pequeña simulación urbana 3D con residentes, autobuses, coches y calles. Usa los controles para cambiar la configuración de la ciudad, pausar o avanzar la simulación e inspeccionar entidades.

<script setup lang="ts">
import { defineComponent, h } from 'vue';

const CityFrame = defineComponent({
    setup: () => () =>
        h('iframe', {
            src: 'https://forge-ecs.vikbite.eu/demos/city/?embed=1',
            title: 'Demo interactiva de ForgeECS City',
            loading: 'lazy',
            allowfullscreen: true,
            style: 'display: block; width: 100%; height: clamp(320px, 72vh, 760px); border: 0;',
        }),
});
</script>

<CityFrame />

### Enlaces

- [Abrir la demo a pantalla completa](https://forge-ecs.vikbite.eu/demos/city/)
- [Ver el repositorio del código fuente](https://github.com/VitProg/forge-ecs-city)
