import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';

/** Извлекает самодостаточные примеры руководства, проверяет strict TS и выполняет их. */
const root = fileURLToPath(new URL('../', import.meta.url));
const packageMetadata = JSON.parse(
    await readFile(new URL('../package.json', import.meta.url), 'utf8'),
);
const chaptersUrl = new URL('full-docs/', import.meta.url);
const chapterNames = (await readdir(chaptersUrl))
    .filter((name) => {
        return name.endsWith('.md');
    })
    .sort();
const sources = [];

for (const name of chapterNames) {
    sources.push({
        file: 'docs/full-docs/' + name,
        markdown: await readFile(new URL(name, chaptersUrl), 'utf8'),
    });
}

const directory = join(root, '.profiles', 'documentation-examples');

await mkdir(directory, { recursive: true });

const names = [];

for (const source of sources) {
    for (const match of source.markdown.matchAll(
        /```ts\r?\n\/\/ doc-check: ([a-z0-9-]+)\r?\n([\s\S]*?)```/g,
    )) {
        if (names.includes(match[1])) {
            throw Error(
                'Duplicate documentation example: ' + match[1] + ' in ' + source.file,
            );
        }

        names.push(match[1]);
        await writeFile(join(directory, `${match[1]}.ts`), match[2]);
    }
}

if (names.length === 0) {
    throw Error('No documentation examples');
}

await writeFile(
    join(directory, 'tsconfig.json'),
    JSON.stringify(
        {
            compilerOptions: {
                target: 'ES2022',
                module: 'NodeNext',
                moduleResolution: 'NodeNext',
                strict: true,
                noUncheckedIndexedAccess: true,
                exactOptionalPropertyTypes: true,
                noImplicitOverride: true,
                verbatimModuleSyntax: true,
                skipLibCheck: false,
                paths: { 'forge-ecs': [join(root, 'src/index.ts')] },
                rootDir: root,
                outDir: join(directory, 'out'),
            },
            files: names.map((name) => {
                return `${name}.ts`;
            }),
        },
        null,
        2,
    ),
);

function execute(args) {
    const result = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8' });

    if (result.status !== 0) {
        throw Error(`${args.join(' ')}\n${result.stdout}\n${result.stderr}`);
    }
}

execute([
    resolve(root, 'node_modules/@typescript/native/bin/tsc'),
    '-p',
    join(directory, 'tsconfig.json'),
]);

for (const name of names) {
    execute([
        join(directory, 'out', '.profiles', 'documentation-examples', `${name}.js`),
    ]);
    console.log(`Documentation example ${name}: OK`);
}

await writeFile(
    new URL('../.profiles/results-documentation-examples.json', import.meta.url),
    JSON.stringify(
        {
            measuredAt: new Date()
                .toISOString(),
            node: process.version,
            libraryVersion: packageMetadata.version,
            source: 'docs/full-docs',
            files: sources.map((source) => {
                return source.file;
            }),
            strictTypeScript: true,
            runtimeExecuted: true,
            total: names.length,
            passed: names.length,
            examples: names,
        },
        null,
        2,
    ) + '\n',
);
console.log(
    `Documentation examples: ${names.length}/${names.length}; strict TS + runtime`,
);
