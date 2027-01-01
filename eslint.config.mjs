import tseslint from 'typescript-eslint';
import stylistic from '@stylistic/eslint-plugin';
import markdown from '@eslint/markdown';
import prettier from 'eslint-config-prettier';
import forgeEcs from './packages/eslint-plugin/index.mjs';

export default [
    {
        ignores: [
            '**/node_modules/**',
            '**/dist/**',
            'site/public/demos/**',
            '**/.*/**',
            '**/chromium-dom.html',
            'bench/doraku/csharp/**',
        ],
    },
    {
        files: ['**/*.md'],
        plugins: { markdown },
        processor: 'markdown/markdown',
    },
    {
        files: ['**/*.{ts,js,mjs}'],
        languageOptions: {
            parser: tseslint.parser,
            ecmaVersion: 'latest',
            sourceType: 'module',
        },
        plugins: {
            '@typescript-eslint': tseslint.plugin,
            '@stylistic': stylistic,
            'forge-ecs': forgeEcs,
        },
        rules: {
            ...prettier.rules,
            curly: ['error', 'all'],
            'arrow-body-style': ['error', 'always'],
            'no-empty': 'error',
            '@typescript-eslint/no-empty-function': 'error',
            'no-unreachable': 'error',
            'no-debugger': 'error',
            'no-eval': 'error',
            '@stylistic/brace-style': ['error', '1tbs', { allowSingleLine: false }],
            '@stylistic/max-statements-per-line': ['error', { max: 1 }],
            '@stylistic/newline-per-chained-call': ['error', { ignoreChainWithDepth: 1 }],
            '@typescript-eslint/naming-convention': [
                'error',
                {
                    selector: 'variable',
                    format: ['camelCase', 'PascalCase', 'UPPER_CASE'],
                    leadingUnderscore: 'allow',
                },
                {
                    selector: ['function', 'method'],
                    format: ['camelCase'],
                    leadingUnderscore: 'allow',
                },
                { selector: 'typeLike', format: ['PascalCase'] },
            ],
            'forge-ecs/descriptor-name': 'error',
            '@stylistic/lines-between-class-members': ['error', 'always'],
            '@stylistic/padding-line-between-statements': [
                'error',
                {
                    blankLine: 'always',
                    prev: '*',
                    next: [
                        'if',
                        'for',
                        'while',
                        'do',
                        'switch',
                        'try',
                        'return',
                        'throw',
                    ],
                },
                {
                    blankLine: 'always',
                    prev: ['if', 'for', 'while', 'do', 'switch', 'try'],
                    next: '*',
                },
                { blankLine: 'always', prev: ['const', 'let', 'var'], next: '*' },
                {
                    blankLine: 'any',
                    prev: ['const', 'let', 'var'],
                    next: ['const', 'let', 'var'],
                },
                { blankLine: 'always', prev: 'import', next: '*' },
                { blankLine: 'any', prev: 'import', next: 'import' },
            ],
            'one-var': ['error', 'never'],
        },
    },
];
