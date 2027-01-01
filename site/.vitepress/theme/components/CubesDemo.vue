<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { withBase } from 'vitepress';

const props = withDefaults(defineProps<{ locale?: 'en' | 'ru' | 'es' }>(), { locale: 'en' });
const messages = {
  en: { loading: 'Loading the scene…', failed: 'The scene could not start. Try reloading this page.', title: 'Interactive Lots of Cubes demo' },
  ru: { loading: 'Загрузка сцены…', failed: 'Не удалось запустить сцену. Попробуйте обновить страницу.', title: 'Интерактивное демо Lots of Cubes' },
  es: { loading: 'Cargando la escena…', failed: 'No se pudo iniciar la escena. Intenta recargar esta página.', title: 'Demo interactiva Lots of Cubes' },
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
    stylesheet.href = withBase('/demos/cubes/native/scene.css');
    const stylesReady = new Promise<void>((resolve, reject) => {
      stylesheet!.onload = () => resolve();
      stylesheet!.onerror = () => reject(new Error('Cubes stylesheet unavailable'));
    });
    document.head.appendChild(stylesheet);
    const url = withBase('/demos/cubes/native/scene.js');
    const [module] = await Promise.all([import(/* @vite-ignore */ url), stylesReady]);
    if (disposed || !host.value) return;
    scene = module.mountDemo(host.value, { embedded: true });
    await scene!.ready;
    if (!disposed) status.value = 'ready';
  } catch (error) {
    if (disposed) return;
    scene?.dispose();
    status.value = 'failed';
    console.error('Cubes scene initialization failed.', error);
  }
});
onBeforeUnmount(() => {
  disposed = true;
  scene?.dispose();
  stylesheet?.remove();
});
</script>

<template>
  <section class="vp-raw native-cubes" :aria-label="messages[props.locale].title" :aria-busy="status === 'loading'">
    <p v-if="status !== 'ready'" role="status">{{ messages[props.locale][status === 'failed' ? 'failed' : 'loading'] }}</p>
    <div ref="host"></div>
  </section>
</template>

<style scoped>
.native-cubes { margin: 24px 0; min-height: 360px; }
.native-cubes > p { padding: 16px; }
</style>
