import { readFile, readdir, stat } from 'node:fs/promises';
import { basename, relative, resolve, sep } from 'node:path';

const [outputArgument, baseArgument] = process.argv.slice(2);

if (!outputArgument || !baseArgument || process.argv.length !== 4) {
    throw new Error('Usage: node check-base-artifact.mjs <output-directory> <base>');
}

if (!baseArgument.startsWith('/') || !baseArgument.endsWith('/')) {
    throw new Error('The expected base must start and end with a slash.');
}

const outputDirectory = resolve(outputArgument);
const assetPattern = /\.(?:css|js|mjs|svg|png|jpe?g|webp|ico|woff2?)(?:[?#]|$)/i;
const referencePattern = /(?:src|href)="([^"]+)"/g;
const htmlFiles = [];

async function collectHtml(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
        const path = resolve(directory, entry.name);

        if (entry.isDirectory()) {
            await collectHtml(path);
        } else if (entry.isFile() && entry.name.endsWith('.html')) {
            htmlFiles.push(path);
        }
    }
}

await collectHtml(outputDirectory);

if (htmlFiles.length === 0) {
    throw new Error(`No HTML pages found in ${outputDirectory}`);
}

let checkedAssets = 0;

for (const htmlFile of htmlFiles) {
    const html = await readFile(htmlFile, 'utf8');

    for (const match of html.matchAll(referencePattern)) {
        const rawReference = match[1];

        if (
            !rawReference ||
            rawReference.startsWith('#') ||
            rawReference.startsWith('//')
        ) {
            continue;
        }

        if (/^(?:https?:|data:|mailto:|tel:)/i.test(rawReference)) {
            continue;
        }

        const path = rawReference.split(/[?#]/, 1)[0] ?? '';

        if (!path.startsWith('/')) {
            continue;
        }

        if (baseArgument === '/' && path.startsWith('/forge-ecs/')) {
            throw new Error(
                `${basename(htmlFile)} contains a GitHub Pages path under the root base: ${path}`,
            );
        }

        if (baseArgument !== '/' && !path.startsWith(baseArgument)) {
            throw new Error(
                `${basename(htmlFile)} has a root-relative reference outside ${baseArgument}: ${path}`,
            );
        }

        if (!assetPattern.test(path)) {
            continue;
        }

        const relativeAsset = decodeURIComponent(path.slice(baseArgument.length));
        const localPath = resolve(outputDirectory, relativeAsset);
        const localRelative = relative(outputDirectory, localPath);

        if (localRelative === '..' || localRelative.startsWith(`..${sep}`)) {
            throw new Error(`Asset reference escapes output directory: ${path}`);
        }

        try {
            if (!(await stat(localPath)).isFile()) {
                throw new Error('not a file');
            }
        } catch {
            throw new Error(
                `${basename(htmlFile)} references a missing local asset: ${path}`,
            );
        }

        checkedAssets += 1;
    }
}

console.log(
    `Artifact base ${baseArgument}: ${htmlFiles.length} pages and ${checkedAssets} local asset references verified.`,
);
