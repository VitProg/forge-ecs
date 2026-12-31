# Lots of Cubes

Исследуйте 3D stress-demo ForgeECS с 1 000–10 000 вращающимися кубами. Выберите пресет, приостановите симуляцию, настройте скорость вращения и вращайте камеру. Для рендеринга используется PixiJS 3D, приложение выбирает WebGPU при наличии и переключается на WebGL2 в остальных случаях.

<script setup lang="ts">
import { defineComponent, h } from 'vue';

const CubesFrame = defineComponent({
    setup: () => () =>
        h('iframe', {
            src: 'https://forge-ecs.vikbite.eu/demos/cubes/?embed=1',
            title: 'Интерактивное демо Lots of Cubes на ForgeECS',
            loading: 'lazy',
            allowfullscreen: true,
            style: 'display: block; width: 100%; height: clamp(420px, 72vh, 760px); border: 0;',
        }),
});
</script>

<CubesFrame />

Чтобы наблюдать за миром через ForgeECS DevTools, добавьте прямой URL iframe демо в Settings расширения, затем откройте DevTools браузера. Подробности — в [руководстве по DevTools](../devtools.md).

### Ссылки

- [Открыть демо на весь экран](https://forge-ecs.vikbite.eu/demos/cubes/)
- [Открыть репозиторий исходного кода](https://github.com/VitProg/forge-ecs-cubes)
