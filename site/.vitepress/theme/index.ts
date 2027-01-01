import type { Theme } from 'vitepress';
import DefaultTheme from 'vitepress/theme';
import NativeDemo from './components/NativeDemo.vue';
import './custom.css';

export default {
    extends: DefaultTheme,
    enhanceApp({ app }) {
        app.component('NativeDemo', NativeDemo);
    },
} satisfies Theme;
