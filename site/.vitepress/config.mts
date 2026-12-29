import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitepress';

const chapterFiles = [
    '01-concepts', '02-installation', '03-quick-start', '04-descriptors-and-types',
    '05-world-and-entities', '06-components', '07-numeric-components', '08-queries',
    '09-tags', '10-multi-components', '11-relations-and-graphs', '12-resources',
    '13-events', '14-systems', '15-features', '16-state', '17-detailed-state',
    '18-snapshots', '19-errors-and-ownership', '20-storage-and-performance',
    '21-recipes', '22-limits', '23-api-reference', '24-benchmarks',
] as const;

type Language = 'en' | 'es' | 'ru';
function pageTitle(language: Language, file: string): string {
    const source = readFileSync(new URL(`../../docs/${language}/${file}.md`, import.meta.url), 'utf8');
    return source.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? file;
}

function sidebar(language: Language, prefix: string, homePath: string, guideLabel: string, referencesLabel: string) {
    return [
        {
            text: guideLabel,
            items: [
                { text: pageTitle(language, 'index'), link: `${prefix}index` },
                { text: pageTitle(language, 'examples'), link: `${prefix}examples` },
                ...chapterFiles.map((name) => ({
                    text: pageTitle(language, name),
                    link: `${prefix}${name}`,
                })),
            ],
        },
        {
            text: referencesLabel,
            items: [
                { text: pageTitle(language, 'ARCHITECTURE'), link: `${prefix}ARCHITECTURE` },
                { text: pageTitle(language, 'FAST-QUERIES'), link: `${prefix}FAST-QUERIES` },
            ],
        },
    ];
}

const enSidebar = sidebar('en', '/', '/', 'Guide', 'References');
const esSidebar = sidebar('es', '/es/', '/es/', 'Guía', 'Referencias');
const ruSidebar = sidebar('ru', '/ru/', '/ru/', 'Руководство', 'Справочные материалы');

function themeConfig(label: string, homePath: string, examplesLabel: string, sidebarItems: ReturnType<typeof sidebar>) {
    return {
        nav: [
            { text: label, link: homePath },
            { text: examplesLabel, link: `${homePath}examples` },
            { text: 'GitHub', link: 'https://github.com/VitProg/forge-ecs' },
        ],
        sidebar: sidebarItems,
        search: { provider: 'local' as const },
        outline: { label },
        socialLinks: [{ icon: 'github', link: 'https://github.com/VitProg/forge-ecs' }],
        editLink: {
            pattern: 'https://github.com/VitProg/forge-ecs/edit/main/docs/:path',
        },
        lastUpdated: { text: label },
    };
}

export default defineConfig({
    title: 'ForgeECS',
    description: 'Typed entity-component-system library for TypeScript',
    base: '/forge-ecs/',
    srcDir: '../docs',
    cleanUrls: true,
    markdown: { html: false },
    lastUpdated: true,
    sitemap: { hostname: 'https://vitprog.github.io/forge-ecs/' },
    rewrites: (sourcePath) => {
        return sourcePath.startsWith('en/') ? sourcePath.slice(3) : sourcePath;
    },
    themeConfig: themeConfig('Documentation', '/', 'Examples', enSidebar),
    locales: {
        root: {
            label: 'English',
            lang: 'en-US',
            themeConfig: themeConfig('English', '/', 'Examples', enSidebar),
        },
        es: {
            label: 'Español',
            lang: 'es-ES',
            link: '/es/',
            title: 'ForgeECS',
            description: 'Biblioteca ECS tipada para TypeScript',
            themeConfig: themeConfig('Español', '/es/', 'Ejemplos', esSidebar),
        },
        ru: {
            label: 'Русский',
            lang: 'ru-RU',
            link: '/ru/',
            title: 'ForgeECS',
            description: 'Типизированная ECS-библиотека для TypeScript',
            themeConfig: themeConfig('Русский', '/ru/', 'Примеры', ruSidebar),
        },
    },
});
