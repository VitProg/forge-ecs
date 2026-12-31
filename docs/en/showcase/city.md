# ForgeECS City

Explore a small 3D city simulation with residents, buses, cars, and streets. Use the controls to change the city setup, pause or step the simulation, and inspect entities.

<script setup lang="ts">
import { defineComponent, h } from 'vue';

const CityFrame = defineComponent({
    setup: () => () =>
        h('iframe', {
            src: 'https://forge-ecs.vikbite.eu/demos/city/?embed=1',
            title: 'Interactive ForgeECS City demo',
            loading: 'lazy',
            allowfullscreen: true,
            style: 'display: block; width: 100%; height: clamp(320px, 72vh, 760px); border: 0;',
        }),
});
</script>

<CityFrame />

### Links

- [Open the demo full screen](https://forge-ecs.vikbite.eu/demos/city/)
- [Browse the source repository](https://github.com/VitProg/forge-ecs-city)
