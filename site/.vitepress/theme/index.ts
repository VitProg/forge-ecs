import type { Theme } from 'vitepress';
import DefaultTheme from 'vitepress/theme';
import CubesDemo from './components/CubesDemo.vue';
import './custom.css';

export default {
    extends: DefaultTheme,
    enhanceApp({ app }) {
        app.component('CubesDemo', CubesDemo);
    },
} satisfies Theme;
