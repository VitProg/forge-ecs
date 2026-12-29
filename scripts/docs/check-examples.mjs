import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';

/** Extracts examples from all language docs, then typechecks and runs them. */
const root = fileURLToPath(new URL('../../', import.meta.url));
const packageMetadata = JSON.parse(
    await readFile(new URL('../../package.json', import.meta.url), 'utf8'),
);
const languages = ['en', 'es', 'ru'];
const sources = [];

for (const language of languages) {
    const directoryUrl = new URL(`../../docs/${language}/`, import.meta.url);
    const chapterNames = (await readdir(directoryUrl))
        .filter((name) => {
            return name.endsWith('.md');
        })
        .sort();

    for (const name of chapterNames) {
        sources.push({
            language,
            file: `docs/${language}/${name}`,
            markdown: await readFile(new URL(name, directoryUrl), 'utf8'),
        });
    }
}

const directory = join(root, '.profiles', 'documentation-examples');

await mkdir(directory, { recursive: true });

const names = [];
const seen = new Set();

for (const source of sources) {
    for (const match of source.markdown.matchAll(
        /```ts\r?\n\/\/ doc-check: ([a-z0-9-]+)\r?\n([\s\S]*?)```/g,
    )) {
        const name = `${source.language}-${match[1]}`;

        if (seen.has(name)) {
            throw Error(
                'Duplicate documentation example: ' + name + ' in ' + source.file,
            );
        }

        seen.add(name);
        names.push(name);
        await writeFile(join(directory, `${name}.ts`), match[2]);
    }
}

if (names.length !== 87) {
    throw Error(`Expected 87 localized examples, found ${names.length}`);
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
                paths: { '@forge-ecs/core': [join(root, 'src/index.ts')] },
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
    new URL('../../.profiles/results-documentation-examples.json', import.meta.url),
    JSON.stringify(
        {
            measuredAt: new Date()
                .toISOString(),
            node: process.version,
            libraryVersion: packageMetadata.version,
            source: 'docs/{en,es,ru}',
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
