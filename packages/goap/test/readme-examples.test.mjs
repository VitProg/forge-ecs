import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

async function load(path) {
    const text = await readFile(new URL(path, import.meta.url), 'utf8');

    return text.replaceAll('\r\n', '\n');
}

test('all README locales show the checked TypeScript examples', async () => {
    const sources = await Promise.all([
        load('../examples/drone-repair.ts'),
        load('../examples/drone-repair-ecs.ts'),
    ]);

    for (const filename of ['README.md', 'README.ru.md', 'README.es.md']) {
        const markdown = await load(`../${filename}`);
        const snippets = Array.from(
            markdown.matchAll(/^```ts\n([\s\S]*?)^```$/gm),
            (match) => {
                return match[1];
            },
        );

        assert.deepEqual(snippets, sources, filename);
    }
});
