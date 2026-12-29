import { readFile, readdir, stat } from 'node:fs/promises';
import { dirname, extname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

/** Собирает локальные Markdown-документы, включая главы полного руководства. */
async function collect(directory) {
    const files = [];

    for (const entry of await readdir(directory, { withFileTypes: true })) {
        const path = resolve(directory, entry.name);

        if (entry.isDirectory()) {
            files.push(...(await collect(path)));
        } else if (entry.name.endsWith('.md')) {
            files.push(path);
        }
    }

    return files;
}

/** Исключает кодовые блоки: литералы и примеры не являются Markdown-ссылками. */
function prose(markdown) {
    return markdown.replace(/^```[^\n]*\r?\n[\s\S]*?^```[^\n]*/gm, '');
}

/** Совместимый с используемыми заголовками GitHub slug, включая дубликаты. */
function anchors(markdown) {
    const result = new Set();
    const occurrences = new Map();

    for (const heading of prose(markdown)
        .matchAll(/^#{1,6}\s+(.+?)\s*#*\s*$/gm)) {
        const slug = heading[1]
            .toLowerCase()
            .replace(/[`*]/g, '')
            .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, '')
            .trim()
            .replace(/\s+/g, '-');
        const duplicate = occurrences.get(slug) ?? 0;

        result.add(slug + (duplicate ? '-' + duplicate : ''));
        occurrences.set(slug, duplicate + 1);
    }

    return result;
}

const files = [resolve(root, 'README.ru.md'), ...(await collect(resolve(root, 'docs')))];
const contents = new Map();

for (const file of files) {
    contents.set(file, await readFile(file, 'utf8'));
}

let checked = 0;
const failures = [];

for (const [file, markdown] of contents) {
    for (const match of prose(markdown)
        .matchAll(/\[[^\]\n]+\]\(([^\s)]+)\)/g)) {
        const link = match[1];

        if (/^(?:[a-z][a-z0-9+.-]*:|\/)/i.test(link)) {
            continue;
        }

        const [path, fragment] = link.split('#');
        const target = path ? resolve(dirname(file), decodeURIComponent(path)) : file;

        try {
            await stat(target);

            if (fragment && extname(target) === '.md') {
                const targetMarkdown =
                    contents.get(target) ?? (await readFile(target, 'utf8'));

                if (
                    !anchors(targetMarkdown)
                        .has(decodeURIComponent(fragment))
                ) {
                    throw new Error('Не найден заголовок #' + fragment);
                }
            }

            checked++;
        } catch (error) {
            failures.push(relative(root, file) + ': ' + link + ' — ' + error.message);
        }
    }
}

if (failures.length) {
    throw new Error(failures.join('\n'));
}

console.log(
    `Documentation links: ${checked} local targets/anchors verified in ${files.length} files`,
);
