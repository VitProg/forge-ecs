# N-body

Исследуйте браузерную 2D-адаптацию примера N-body из Fennecs. Выберите 1, 25, 100 или 400 независимых клеток, приостановите или сбросьте симуляцию, настройте масштаб времени и панорамируйте или масштабируйте вид.

<script setup lang="ts">
import { defineComponent, h } from 'vue';

const NBodyFrame = defineComponent({
    setup: () => () =>
        h('iframe', {
            src: 'https://forge-ecs.vikbite.eu/demos/nbody/?embed=1',
            title: 'Интерактивное демо N-body на ForgeECS',
            loading: 'lazy',
            allowfullscreen: true,
            style: 'display: block; width: 100%; height: clamp(420px, 72vh, 760px); border: 0;',
        }),
});
</script>

<NBodyFrame />

Чтобы наблюдать за миром через ForgeECS DevTools, добавьте прямой URL iframe демо в Settings расширения, затем откройте DevTools браузера. Подробности — в [руководстве по DevTools](../devtools.md).

### Ссылки

- [Открыть демо на весь экран](https://forge-ecs.vikbite.eu/demos/nbody/)
- [Открыть репозиторий исходного кода](https://github.com/VitProg/forge-ecs-nbody)
- [Описание N-body в Fennecs](https://github.com/outfox/fennecs/blob/main/doc/examples/NBody.md)
