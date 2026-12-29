#!/usr/bin/env node
import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const outputDirectory = new URL('../dist/', import.meta.url);
const files = (await readdir(outputDirectory))
    .filter((name) => {
        return name.endsWith('.js');
    })
    .sort();
const slugs = files.map((name) => {
    return name.slice(0, -3);
});
const args = process.argv.slice(2);

if (args.length === 1 && args[0] === '--list') {
    console.log(slugs.join('\n'));
    process.exit(0);
}

if (args.length > 1 || (args.length === 1 && args[0]?.startsWith('-'))) {
    console.error('Usage: forge-ecs-examples [--list | <example-slug>]');
    process.exit(2);
}

if (files.length === 0) {
    console.error('No compiled examples were found in this package.');
    process.exit(1);
}

const selected = args.length === 0 ? files : [`${args[0]}.js`];

if (args.length === 1 && !files.includes(selected[0])) {
    console.error(`Unknown example "${args[0]}". Use --list to see available examples.`);
    process.exit(2);
}

for (const name of selected) {
    const path = fileURLToPath(new URL(name, outputDirectory));
    const result = spawnSync(process.execPath, [path], { stdio: 'inherit' });

    if (result.error) {
        throw result.error;
    }

    if (result.status !== 0) {
        process.exit(result.status ?? 1);
    }
}

console.log(`Examples: ${selected.length} program(s) completed`);
