import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const runner = fileURLToPath(
    new URL('../examples/bin/forge-ecs-examples.mjs', import.meta.url),
);
const result = spawnSync(process.execPath, [runner, ...process.argv.slice(2)], {
    stdio: 'inherit',
});

if (result.error) {
    throw result.error;
}

process.exit(result.status ?? 1);
