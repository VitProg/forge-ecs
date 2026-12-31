# ForgeECS City

Исследуйте небольшую 3D-симуляцию города с жителями, автобусами, автомобилями и улицами. В настройках можно изменить параметры города, приостановить или пошагово запустить симуляцию и изучить сущности.

<script setup lang="ts">
import { defineComponent, h } from 'vue';

const CityFrame = defineComponent({
    setup: () => () =>
        h('iframe', {
            src: 'https://forge-ecs.vikbite.eu/demos/city/?embed=1',
            title: 'Интерактивная демо ForgeECS City',
            loading: 'lazy',
            allowfullscreen: true,
            style: 'display: block; width: 100%; height: clamp(320px, 72vh, 760px); border: 0;',
        }),
});
</script>

<CityFrame />

### Ссылки

- [Открыть демо на весь экран](https://forge-ecs.vikbite.eu/demos/city/)
- [Открыть репозиторий исходного кода](https://github.com/VitProg/forge-ecs-city)
