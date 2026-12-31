# N-body

Explore the 2D browser adaptation of the Fennecs N-body example. Choose 1, 25, 100, or 400 independent cells, pause or reset the simulation, adjust time scale, and pan or zoom the view.

<script setup lang="ts">
import { defineComponent, h } from 'vue';

const NBodyFrame = defineComponent({
    setup: () => () =>
        h('iframe', {
            src: 'https://forge-ecs.vikbite.eu/demos/nbody/?embed=1',
            title: 'Interactive ForgeECS N-body demo',
            loading: 'lazy',
            allowfullscreen: true,
            style: 'display: block; width: 100%; height: clamp(420px, 72vh, 760px); border: 0;',
        }),
});
</script>

<NBodyFrame />

For live world inspection with ForgeECS DevTools, add the demo's direct iframe URL in the extension Settings, then open browser DevTools. See the [DevTools guide](../devtools.md).

### Links

- [Open the demo full screen](https://forge-ecs.vikbite.eu/demos/nbody/)
- [Browse the source repository](https://github.com/VitProg/forge-ecs-nbody)
- [Fennecs N-body walkthrough](https://github.com/outfox/fennecs/blob/main/doc/examples/NBody.md)
