# Lots of Cubes

Explore the ForgeECS 3D stress demo with 1,000 to 10,000 animated cubes. Choose a preset, pause the simulation, adjust rotation speed, and orbit the camera. Rendering uses PixiJS 3D and selects WebGPU when available, with WebGL2 as a fallback.

<script setup lang="ts">
import { defineComponent, h } from 'vue';

const CubesFrame = defineComponent({
    setup: () => () =>
        h('iframe', {
            src: 'https://forge-ecs.vikbite.eu/demos/cubes/?embed=1',
            title: 'Interactive Lots of Cubes ForgeECS demo',
            loading: 'lazy',
            allowfullscreen: true,
            style: 'display: block; width: 100%; height: clamp(420px, 72vh, 760px); border: 0;',
        }),
});
</script>

<CubesFrame />

For live world inspection with ForgeECS DevTools, add the demo's direct iframe URL in the extension Settings, then open browser DevTools. See the [DevTools guide](../devtools.md).

### Links

- [Open the demo full screen](https://forge-ecs.vikbite.eu/demos/cubes/)
- [Browse the source repository](https://github.com/VitProg/forge-ecs-cubes)
