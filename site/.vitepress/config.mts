import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { brandSeoHead } from './brand-seo.mts';
import { defineConfig } from 'vitepress';

type Language = 'en' | 'es' | 'ru';
const guideGroups = [
    { key: 'start', files: ['index', '01-concepts', '02-installation', '03-quick-start', '04-descriptors-and-types'] },
    { key: 'entities', files: ['05-world-and-entities', '06-components', '07-numeric-components', '09-tags', '10-multi-components'] },
    { key: 'queries', files: ['08-queries', '11-relations-and-graphs'] },
    { key: 'app', files: ['12-resources', '13-events', '14-systems', '15-features'] },
    { key: 'state', files: ['16-state', '17-detailed-state', '18-snapshots'] },
    { key: 'reference', files: ['19-errors-and-ownership', '20-storage-and-performance', '21-recipes', '22-limits', '23-api-reference', '24-benchmarks', 'ARCHITECTURE', 'FAST-QUERIES'] },
] as const;
const exampleGroups = [
    { key: 'foundation', files: ['basics', 'components-tags'] },
    { key: 'query', files: ['queries', 'numeric-columns', 'batch-copy', 'multi', 'relations-graphs'] },
    { key: 'app', files: ['movement', 'resources', 'events', 'systems', 'features'] },
    { key: 'state', files: ['state-events', 'detailed-state', 'destruction', 'snapshots', 'contracts'] },
] as const;
const labels = {
    en: {
        start: 'Getting started', entities: 'Entities and data', queries: 'Queries', app: 'Application logic', state: 'State and persistence', reference: 'Architecture and reference', packages: 'Optional packages',
        foundation: 'Foundations', query: 'Queries and data operations', examplesApp: 'Application logic', examplesState: 'State, persistence, and safety', guide: 'Guide', examples: 'Examples', references: 'References', showcase: 'Showcase', changelog: 'Changelog', unpublished: 'Unpublished packages', language: 'Choose language',
    },
    es: {
        start: 'Primeros pasos', entities: 'Entidades y datos', queries: 'Consultas', app: 'Organización de la lógica', state: 'Estado y persistencia', reference: 'Arquitectura y referencia', packages: 'Paquetes opcionales',
        foundation: 'Fundamentos', query: 'Consultas y operaciones de datos', examplesApp: 'Lógica de aplicación', examplesState: 'Estado, persistencia y seguridad', guide: 'Guía', examples: 'Ejemplos', references: 'Referencias', showcase: 'Proyectos destacados', changelog: 'Cambios', unpublished: 'Paquetes sin publicar', language: 'Elegir idioma',
    },
    ru: {
        start: 'Начало работы', entities: 'Сущности и данные', queries: 'Запросы', app: 'Организация логики', state: 'Состояние и сохранение', reference: 'Архитектура и справка', packages: 'Дополнительные пакеты',
        foundation: 'Основы и данные', query: 'Запросы и операции с данными', examplesApp: 'Логика приложения', examplesState: 'Состояние, сохранение и безопасность', guide: 'Руководство', examples: 'Примеры', references: 'Справка', showcase: 'Большие примеры', changelog: 'История изменений', unpublished: 'Неопубликованные пакеты', language: 'Выбрать язык',
    },
} as const;
const exampleTitles = {
    en: { foundation: 'Foundations', query: 'Queries and data operations', examplesApp: 'Application logic', examplesState: 'State, persistence, and safety' },
    es: { foundation: 'Fundamentos', query: 'Consultas y operaciones de datos', examplesApp: 'Lógica de aplicación', examplesState: 'Estado, persistencia y seguridad' },
    ru: { foundation: 'Основы и данные', query: 'Запросы и операции с данными', examplesApp: 'Логика приложения', examplesState: 'Состояние, сохранение и безопасность' },
} as const;
const prefixFor: Record<Language, string> = { en: '/', es: '/es/', ru: '/ru/' };
function pageTitle(language: Language, file: string): string {
    const source = readFileSync(new URL(`../../docs/${language}/${file}.md`, import.meta.url), 'utf8');
    return source.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? file;
}
function sidebar(language: Language) {
    const prefix = prefixFor[language];
    const tr = labels[language];
    return [
        {
            text: tr.guide,
            items: guideGroups.map((group) => ({
                text: tr[group.key],
                collapsed: true,
                items: group.files.map((file) => ({ text: pageTitle(language, file), link: `${prefix}${file}` })),
            })),
        },
        {
            text: tr.packages,
            collapsed: true,
            items: ['movement', 'grid', 'path-finding', 'path-following', 'spatial', 'crowd', 'pixi', 'pixi-3d', 'utility-ai', 'goap', 'jobs', 'inventory', 'ik', 'devtools'].map((file) => {
                return {
                    text: pageTitle(language, file),
                    link: `${prefix}${file}`,
                    ...(file === 'devtools' ? {
                        items: [{ text: pageTitle(language, 'devtools-privacy'), link: `${prefix}devtools-privacy` }],
                    } : {}),
                };
            }),
        },
        {
            text: tr.examples,
            collapsed: true,
            items: [
                { text: pageTitle(language, 'examples'), link: `${prefix}examples` },
                ...exampleGroups.map((group) => {
                    const titleKey = group.key === 'app' ? 'examplesApp' : group.key === 'state' ? 'examplesState' : group.key;
                    return {
                        text: exampleTitles[language][titleKey],
                        collapsed: true,
                        items: group.files.map((slug) => ({ text: pageTitle(language, `examples/${slug}`), link: `${prefix}examples/${slug}` })),
                    };
                }),
            ],
        },
        {
            text: tr.showcase,
            collapsed: true,
            items: [
                { text: pageTitle(language, 'showcase'), link: `${prefix}showcase` },
                { text: pageTitle(language, 'showcase/city'), link: `${prefix}showcase/city` },
                { text: pageTitle(language, 'showcase/settlement'), link: `${prefix}showcase/settlement` },
                { text: pageTitle(language, 'showcase/cubes'), link: `${prefix}showcase/cubes` },
                { text: pageTitle(language, 'showcase/nbody'), link: `${prefix}showcase/nbody` },
            ],
        },
        {
            text: tr.changelog,
            collapsed: false,
            link: `${prefix}changelog`,
            items: [
                { text: tr.changelog, link: `${prefix}changelog` },
                ...['core', 'movement', 'path-following', 'spatial', 'crowd', 'pixi', 'pixi-3d', 'utility-ai', 'ik', 'eslint-plugin', 'examples', 'devtools', 'devtools-pixi'].map((name) => ({
                    text: `@forge-ecs/${name}`,
                    link: `${prefix}changelog/${name}`,
                })),
                {
                    text: tr.unpublished,
                    collapsed: true,
                    items: ['goap', 'grid', 'inventory', 'jobs', 'path-finding'].map((name) => ({
                        text: `@forge-ecs/${name}`,
                        link: `${prefix}changelog/${name}`,
                    })),
                },
            ],
        },
        {
            text: tr.references,
            collapsed: true,
            items: [
                { text: pageTitle(language, 'ARCHITECTURE'), link: `${prefix}ARCHITECTURE` },
                { text: pageTitle(language, 'FAST-QUERIES'), link: `${prefix}FAST-QUERIES` },
                { text: pageTitle(language, 'eslint'), link: `${prefix}eslint` },
                ...(language === 'ru' ? [{ text: pageTitle(language, 'devtools-observation'), link: '/ru/devtools-observation' }] : []),
            ],
        },
    ];
}
const enSidebar = sidebar('en');
const esSidebar = sidebar('es');
const ruSidebar = sidebar('ru');
function themeConfig(guideLabel: string, homePath: string, examplesLabel: string, showcaseLabel: string, changelogLabel: string, languageLabel: string, sidebarItems: ReturnType<typeof sidebar>) {
    return {
        logo: { light: '/brand/logo-light.svg', dark: '/brand/logo.svg', alt: 'ForgeECS' },
        nav: [
            { text: guideLabel, link: homePath },
            { text: examplesLabel, link: `${homePath}examples` },
            { text: showcaseLabel, link: `${homePath}showcase` },
            { text: changelogLabel, link: `${homePath}changelog` },
            { text: 'GitHub', link: 'https://github.com/VitProg/forge-ecs' },
        ],
        langMenuLabel: languageLabel,
        sidebar: sidebarItems,
        search: { provider: 'local' as const },
        outline: { label: guideLabel },
        socialLinks: [{ icon: 'github', link: 'https://github.com/VitProg/forge-ecs' }],
        editLink: { pattern: 'https://github.com/VitProg/forge-ecs/edit/main/docs/:path' },
        lastUpdated: { text: guideLabel },
    };
}
export default defineConfig({
    title: 'ForgeECS',
    description: 'Typed entity-component-system library for TypeScript',
    base: process.env.VITEPRESS_BASE ?? '/',
    ...(process.env.VITEPRESS_OUT_DIR
        ? { outDir: process.env.VITEPRESS_OUT_DIR }
        : {}),
    srcDir: '../docs',
    vite: { publicDir: fileURLToPath(new URL('../public/', import.meta.url)) },
    transformHead: brandSeoHead,
    cleanUrls: true,
    markdown: { html: true },
    lastUpdated: true,
    sitemap: { hostname: process.env.VITEPRESS_SITE_ORIGIN ?? 'https://forge-ecs.vikbite.eu/' },
    rewrites: (sourcePath) => sourcePath.startsWith('en/') ? sourcePath.slice(3) : sourcePath,
    themeConfig: themeConfig('Guide', '/', 'Examples', labels.en.showcase, labels.en.changelog, labels.en.language, enSidebar),
    locales: {
        root: { label: 'English', lang: 'en-US', themeConfig: themeConfig('Guide', '/', 'Examples', labels.en.showcase, labels.en.changelog, labels.en.language, enSidebar) },
        es: { label: 'Español', lang: 'es-ES', link: '/es/', title: 'ForgeECS', description: 'Biblioteca ECS tipada para TypeScript', themeConfig: themeConfig('Guía', '/es/', 'Ejemplos', labels.es.showcase, labels.es.changelog, labels.es.language, esSidebar) },
        ru: { label: 'Русский', lang: 'ru-RU', link: '/ru/', title: 'ForgeECS', description: 'Типизированная ECS-библиотека для TypeScript', themeConfig: themeConfig('Руководство', '/ru/', 'Примеры', labels.ru.showcase, labels.ru.changelog, labels.ru.language, ruSidebar) },
    },
});
