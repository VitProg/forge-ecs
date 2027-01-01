<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { withBase } from 'vitepress';
import sources from '../../../demo-sources.json';

const props = withDefaults(
    defineProps<{ demo: 'cubes' | 'city' | 'nbody' | 'settlement'; locale?: 'en' | 'ru' | 'es' }>(),
    { locale: 'en' },
);
const messages = {
    en: {
        loading: 'Loading the scene…',
        failed: 'The scene could not start. Try reloading this page.',
        title: 'Interactive ForgeECS demo',
    },
    ru: {
        loading: 'Загрузка сцены…',
        failed: 'Не удалось запустить сцену. Попробуйте обновить страницу.',
        title: 'Интерактивное демо ForgeECS',
    },
    es: {
        loading: 'Cargando la escena…',
        failed: 'No se pudo iniciar la escena. Intenta recargar esta página.',
        title: 'Demo interactiva de ForgeECS',
    },
};
const host = ref<HTMLElement>();
const status = ref<'loading' | 'ready' | 'failed'>('loading');
let disposed = false;
let scene: { ready: Promise<void>; dispose(): void } | undefined;
let stylesheet: HTMLLinkElement | undefined;

onMounted(async () => {
    try {
        stylesheet = document.createElement('link');
        stylesheet.rel = 'stylesheet';
        const base = '/demos/' + props.demo + '/native/' + sources[props.demo].ref + '/';
        stylesheet.href = withBase(base + 'scene.css');
        const stylesReady = new Promise<void>((resolve, reject) => {
            stylesheet!.onload = () => resolve();
            stylesheet!.onerror = () => reject(new Error('Demo stylesheet unavailable'));
        });
        document.head.appendChild(stylesheet);
        const url = withBase(base + 'scene.js');
        const [module] = await Promise.all([import(/* @vite-ignore */ url), stylesReady]);
        if (disposed || !host.value) return;
        scene = module.mountDemo(host.value, { embedded: true });
        await scene!.ready;
        if (!disposed) status.value = 'ready';
    } catch (error) {
        if (disposed) return;
        scene?.dispose();
        status.value = 'failed';
        console.error('Demo scene initialization failed.', error);
    }
});
onBeforeUnmount(() => {
    disposed = true;
    scene?.dispose();
    stylesheet?.remove();
});
</script>

<template>
    <section
        class="vp-raw native-demo"
        :aria-label="messages[props.locale].title"
        :aria-busy="status === 'loading'"
    >
        <p v-if="status !== 'ready'" role="status">
            {{ messages[props.locale][status === 'failed' ? 'failed' : 'loading'] }}
        </p>
        <div ref="host"></div>
    </section>
</template>

<style scoped>
.native-demo {
    margin: 24px 0;
    min-height: 360px;
}
.native-demo > p {
    padding: 16px;
}
.native-demo :deep(.forge-settlement-demo .fs-header h2) {
    padding: 0;
    border: 0;
}
</style>
