import { createHash, randomUUID } from 'node:crypto';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { isAbsolute, join, relative as pathRelative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    executionModes,
    defaultConfiguration,
} from '../../dist/bench/optimization/scenarios.js';

const packageRoot = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const repositoryRoot = resolve(packageRoot, '..');
const resultsRoot = join(packageRoot, 'bench', 'optimization');
const profileRoot = join(packageRoot, '.profiles', 'benchmark-refresh');
const statusPath = join(packageRoot, '.profiles', 'benchmark-refresh-status.json');
const csharpDll = join(
    packageRoot,
    'bench',
    'doraku',
    'csharp',
    'bin',
    'Release',
    'net8.0',
    'DorakuComparison.dll',
);
const nodeExecutable = process.execPath;
const chromeExecutable = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const expectedScenarioCount = 10;
const modes = [...executionModes];
let resumeRunId;

for (let index = 2; index < process.argv.length; index += 1) {
    const argument = process.argv[index];

    if (argument === '--resume' && process.argv[index + 1]) {
        resumeRunId = process.argv[index + 1];
        index += 1;
    } else {
        throw new Error(`Неизвестный аргумент: ${argument}`);
    }
}

const now = new Date();
const runTimestamp = now.toISOString();
const compactTimestamp = runTimestamp.replaceAll(/[-:.]/g, '');
const randomId = randomUUID();
const randomSuffix = randomId.substring(0, 8);
const runId = resumeRunId ?? `${compactTimestamp}-${randomSuffix}`;

if (!/^[A-Za-z0-9._-]+$/.test(runId) || runId === '.' || runId === '..') {
    throw new Error('Недопустимый runId');
}

const runRoot = join(profileRoot, runId);
const configuration = {
    entityCount: 100000,
    warmup: 10,
    iterations: 20,
    samples: 5,
    creationWarmup: 2,
};

if (JSON.stringify(configuration) !== JSON.stringify(defaultConfiguration)) {
    throw new Error('Встроенная конфигурация протокола отличается от текущего harness');
}

if (modes.length !== 17) {
    throw new Error(`Ожидалось 17 execution modes, получено ${modes.length}`);
}

await mkdir(runRoot, { recursive: true });

const statusStartedAt = new Date();
const status = {
    runId,
    startedAt: statusStartedAt.toISOString(),
    phase: 'preflight',
    current: null,
    completed: [],
    configuration,
};

async function persistStatus() {
    await mkdir(join(packageRoot, '.profiles'), { recursive: true });
    await writeFile(statusPath, `${JSON.stringify(status, null, 2)}\n`);
}

async function runProcess(command, args, options = {}) {
    const child = spawn(command, args, {
        cwd: options.cwd ?? packageRoot,
        windowsHide: true,
        stdio: options.stdio ?? 'ignore',
        ...options.spawnOptions,
    });
    const [code, signal] = await once(child, 'close');

    if (code !== 0) {
        throw new Error(
            `${command} завершился с code=${code}, signal=${signal ?? 'none'}`,
        );
    }
}

async function fileExists(path) {
    try {
        await readFile(path);

        return true;
    } catch (error) {
        if (error?.code === 'ENOENT') {
            return false;
        }

        throw error;
    }
}

async function getSourceProvenance() {
    const safeDirectory = repositoryRoot.replaceAll('\\', '/');
    const gitPrefix = ['-c', `safe.directory=${safeDirectory}`];
    const gitOutput = await captureProcess('git', [...gitPrefix, 'rev-parse', 'HEAD']);
    const dirtyOutput = await captureProcess('git', [
        ...gitPrefix,
        'status',
        '--porcelain',
    ]);
    const sourcePaths = [
        'bench/optimization/run.mjs',
        'bench/optimization/browser.mjs',
        'bench/optimization/churn.mjs',
        'dist/bench/optimization/scenarios.js',
        'src/world.ts',
        'src/numeric.ts',
        'dist/src/world.js',
        'dist/src/numeric.js',
        'bench/node.mjs',
        'bench/workload.mjs',
        'bench/browser.mjs',
        'bench/index.html',
        'bench/doraku/node.mjs',
        'dist/bench/doraku/scenarios.js',
        'bench/doraku/browser.mjs',
        'bench/doraku/index.html',
        'bench/allocations.mjs',
    ];
    const sourceHash = createHash('sha256');

    for (const relativePath of sourcePaths) {
        sourceHash.update(relativePath);
        sourceHash.update(await readFile(join(packageRoot, relativePath)));
    }

    sourceHash.update('DorakuComparison.dll');
    sourceHash.update(await readFile(csharpDll));

    return {
        sourceGitCommit: gitOutput.trim(),
        sourceGitDirty: dirtyOutput.trim().length > 0,
        sourceHashSha256: sourceHash.digest('hex'),
    };
}

async function captureProcess(command, args) {
    return await new Promise((resolvePromise, rejectPromise) => {
        const child = spawn(command, args, { cwd: packageRoot, windowsHide: true });
        let output = '';
        let errorOutput = '';

        child.stdout.setEncoding('utf8');
        child.stderr.setEncoding('utf8');
        child.stdout.on('data', (chunk) => {
            output += chunk;
        });
        child.stderr.on('data', (chunk) => {
            errorOutput += chunk;
        });
        child.on('error', rejectPromise);
        child.on('close', (code) => {
            if (code !== 0) {
                rejectPromise(new Error(`${command} failed: ${errorOutput}`));

                return;
            }

            resolvePromise(output);
        });
    });
}

async function runToFiles(command, args, outputPath, logPath) {
    const output = await import('node:fs').then(({ createWriteStream }) => {
        return createWriteStream(outputPath);
    });
    const log = await import('node:fs').then(({ createWriteStream }) => {
        return createWriteStream(logPath);
    });
    const child = spawn(command, args, {
        cwd: packageRoot,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
    });

    child.stdout.pipe(output);
    child.stderr.pipe(log);
    const outputClosed = once(output, 'close');
    const logClosed = once(log, 'close');
    const [code, signal] = await once(child, 'close');

    await Promise.all([outputClosed, logClosed]);

    if (code !== 0) {
        throw new Error(
            `${command} завершился с code=${code}, signal=${signal ?? 'none'}`,
        );
    }
}

async function runChrome(url, name) {
    const profilePath = join(runRoot, `chrome-${name}`);
    const dumpPath = join(runRoot, `chrome-${name}.html`);
    const logPath = join(runRoot, `chrome-${name}.log`);

    await mkdir(profilePath, { recursive: true });
    await runToFiles(
        chromeExecutable,
        [
            '--headless=new',
            '--disable-gpu',
            '--disable-background-networking',
            '--no-first-run',
            '--no-default-browser-check',
            '--disable-extensions',
            '--js-flags=--expose-gc',
            `--user-data-dir=${profilePath}`,
            '--dump-dom',
            url,
        ],
        dumpPath,
        logPath,
    );

    return await readFile(dumpPath, 'utf8');
}

function validateSuite(document, expectedMode, source) {
    if (document.error || document.ecsOptimizationError) {
        throw new Error(`${source}: result contains an error field`);
    }

    if (document.schemaVersion !== 1 || document.libraryVersion !== '0.4.0') {
        throw new Error(`${source}: schema or libraryVersion mismatch`);
    }

    if (
        document.mode !== expectedMode ||
        document.upstreamCommit !== 'e04b02726a8332015ee02efa8d1287cefe418c8a'
    ) {
        throw new Error(`${source}: mode or upstream checksum mismatch`);
    }

    if (JSON.stringify(document.configuration) !== JSON.stringify(configuration)) {
        throw new Error(`${source}: protocol configuration mismatch`);
    }

    if (
        !Array.isArray(document.results) ||
        document.results.length !== expectedScenarioCount
    ) {
        throw new Error(`${source}: expected ${expectedScenarioCount} cases`);
    }

    const scenarioNames = new Set();

    for (const row of document.results) {
        if (row.mode !== expectedMode || row.entityCount !== configuration.entityCount) {
            throw new Error(`${source}: case mode/entityCount mismatch`);
        }

        if (!Array.isArray(row.samples) || row.samples.length !== configuration.samples) {
            throw new Error(`${source}: sample count mismatch for ${row.scenario}`);
        }

        const caseKey = `${row.scenario}:${row.entityPadding}`;

        if (scenarioNames.has(caseKey)) {
            throw new Error(`${source}: duplicate scenario ${row.scenario}`);
        }

        scenarioNames.add(caseKey);
        const checksums = row.samples.map((sample) => {
            return sample.checksum;
        });

        if (
            checksums.some((checksum) => {
                return !Number.isFinite(checksum) || checksum !== checksums[0];
            })
        ) {
            throw new Error(
                `${source}: invalid or inconsistent checksum for ${row.scenario}`,
            );
        }

        if (
            row.samples.some((sample) => {
                return !Number.isFinite(sample.elapsedMs) || sample.elapsedMs < 0;
            })
        ) {
            throw new Error(`${source}: invalid timing for ${row.scenario}`);
        }
    }
}

function decodeHtmlEntities(value) {
    return (
        value
            .replaceAll('&quot;', '"')
            .replaceAll('&#39;', "'")
            .replaceAll('&lt;', '<')
            .replaceAll('&gt;', '>')
            .replaceAll('&amp;', '&')
    );
}

async function parseChromiumDump(dumpPath, mode) {
    const html = await readFile(dumpPath, 'utf8');
    const match = html.match(/<pre\b[^>]*id=["']result["'][^>]*>([\s\S]*?)<\/pre>/i);

    if (!match) {
        throw new Error(`Chromium DOM не содержит #result для ${mode}`);
    }

    const content = decodeHtmlEntities(match[1].trim());

    if (!content.startsWith('{')) {
        throw new Error(`Chromium завершил страницу с ошибкой: ${content.slice(0, 500)}`);
    }

    return JSON.parse(content);
}

function parseChromiumHtml(html, label) {
    const match = html.match(/<pre\b[^>]*id=["']result["'][^>]*>([\s\S]*?)<\/pre>/i);

    if (!match) {
        throw new Error(`${label}: Chromium DOM не содержит #result`);
    }

    const content = decodeHtmlEntities(match[1].trim());

    if (!content.startsWith('{')) {
        throw new Error(`${label}: benchmark вернул ошибку: ${content.slice(0, 500)}`);
    }

    return JSON.parse(content);
}

async function startServer(port) {
    const server = createServer(async (request, response) => {
        try {
            const pathname = new URL(request.url ?? '/', `http://127.0.0.1:${port}`)
                .pathname;
            const routePath =
                pathname === '/health' ? null : `.${decodeURIComponent(pathname)}`;

            if (pathname === '/health') {
                response.writeHead(200, { 'Content-Type': 'text/plain' });
                response.end('ok');

                return;
            }

            const target = resolve(packageRoot, routePath);
            const resolvedRelativePath = pathRelative(packageRoot, target);

            if (
                isAbsolute(resolvedRelativePath) ||
                resolvedRelativePath.startsWith('..')
            ) {
                response.writeHead(403);
                response.end();

                return;
            }

            const body = await readFile(target);

            response.writeHead(200, {
                'Content-Type': target.endsWith('.html')
                    ? 'text/html'
                    : 'text/javascript',
            });
            response.end(body);
        } catch {
            response.writeHead(404);
            response.end();
        }
    });

    server.listen(port, '127.0.0.1');
    await once(server, 'listening');

    return server;
}

async function validateExisting(path, mode, runIdExpected) {
    if (!(await fileExists(path))) {
        return false;
    }

    try {
        const document = JSON.parse(await readFile(path, 'utf8'));

        validateSuite(document, mode, path);

        return document.refreshRunId === runIdExpected;
    } catch {
        return false;
    }
}

async function writeRawResult(path, document, provenance) {
    const output = {
        ...document,
        refreshRunId: runId,
        ...provenance,
    };

    await writeFile(path, `${JSON.stringify(output, null, 2)}\n`);
}

const provenance = await getSourceProvenance();
const serverPort = 8745;
let server;

try {
    status.phase = 'running';
    await access(chromeExecutable);
    await access(csharpDll);
    await access(join(packageRoot, 'bench', 'optimization', 'run.mjs'));
    await access(join(packageRoot, 'bench', 'optimization', 'browser.mjs'));

    const csharpOutputPath = join(resultsRoot, 'results-csharp-current.json');

    status.current = 'csharp';
    await persistStatus();

    let csharpWasResumed = false;

    if (resumeRunId && (await fileExists(csharpOutputPath))) {
        try {
            const existingCsharp = JSON.parse(await readFile(csharpOutputPath, 'utf8'));

            csharpWasResumed = existingCsharp.refreshRunId === runId;
        } catch {
            csharpWasResumed = false;
        }
    }

    if (!csharpWasResumed) {
        await runProcess('dotnet', [csharpDll, '--output', csharpOutputPath]);
    }

    const csharpDocument = JSON.parse(await readFile(csharpOutputPath, 'utf8'));

    if (
        csharpDocument.configuration?.entityCount !== configuration.entityCount ||
        csharpDocument.configuration?.warmup !== configuration.warmup ||
        csharpDocument.configuration?.iterations !== configuration.iterations ||
        csharpDocument.configuration?.samples !== configuration.samples ||
        csharpDocument.configuration?.creationWarmup !== configuration.creationWarmup ||
        csharpDocument.configuration?.collectBetweenFixtures !== true ||
        !Array.isArray(csharpDocument.results) ||
        csharpDocument.results.length !== 30
    ) {
        throw new Error('C# result configuration/case count mismatch');
    }

    const csharpCaseKeys = new Set();

    for (const row of csharpDocument.results) {
        const key = `${row.framework}:${row.scenario}:${row.entityPadding}`;

        if (
            csharpCaseKeys.has(key) ||
            row.entityCount !== configuration.entityCount ||
            !Array.isArray(row.samples) ||
            row.samples.length !== configuration.samples
        ) {
            throw new Error(`C# invalid/duplicate case ${key}`);
        }

        csharpCaseKeys.add(key);
        const checksums = row.samples.map((sample) => {
            return sample.checksum;
        });

        if (
            checksums.some((checksum) => {
                return !Number.isFinite(checksum) || checksum !== checksums[0];
            }) ||
            row.samples.some((sample) => {
                return !Number.isFinite(sample.elapsedMs) || sample.elapsedMs < 0;
            })
        ) {
            throw new Error(`C# invalid timing/checksum ${key}`);
        }
    }

    await writeRawResult(csharpOutputPath, csharpDocument, provenance);
    await writeRawResult(
        join(packageRoot, 'bench', 'doraku', 'results-csharp-win32.json'),
        csharpDocument,
        provenance,
    );
    status.completed.push('csharp');
    status.current = 'node';
    await persistStatus();
    console.log(`[${runId}] C# завершён`);

    for (const mode of modes) {
        const outputPath = join(resultsRoot, `results-node-${mode}.json`);

        status.current = `node:${mode}`;
        await persistStatus();

        if (!(resumeRunId && (await validateExisting(outputPath, mode, runId)))) {
            const logPath = join(runRoot, `node-${mode}.log`);
            const logHandle = await import('node:fs/promises').then(({ open }) => {
                return open(logPath, 'w');
            });
            const child = spawn(
                nodeExecutable,
                [
                    '--expose-gc',
                    'bench/optimization/run.mjs',
                    '--mode',
                    mode,
                    '--output',
                    outputPath,
                ],
                {
                    cwd: packageRoot,
                    windowsHide: true,
                    stdio: ['ignore', logHandle.fd, logHandle.fd],
                },
            );
            const [code] = await once(child, 'close');

            await logHandle.close();

            if (code !== 0) {
                throw new Error(`Node ${mode} завершился с code=${code}`);
            }

            const document = JSON.parse(await readFile(outputPath, 'utf8'));

            validateSuite(document, mode, outputPath);
            await writeRawResult(outputPath, document, provenance);
        }

        status.completed.push(`node:${mode}`);
        await persistStatus();
        console.log(`[${runId}] Node ${mode} завершён (${status.completed.length}/41)`);
    }

    server = await startServer(serverPort);
    const healthResponse = await fetch(`http://127.0.0.1:${serverPort}/health`);

    if (!healthResponse.ok || (await healthResponse.text()) !== 'ok') {
        throw new Error('Loopback benchmark server health check failed');
    }

    for (const mode of modes) {
        const outputPath = join(resultsRoot, `results-chromium-${mode}.json`);

        status.current = `chromium:${mode}`;
        await persistStatus();

        if (!(resumeRunId && (await validateExisting(outputPath, mode, runId)))) {
            const url = `http://127.0.0.1:${serverPort}/bench/optimization/index.html?mode=${encodeURIComponent(mode)}`;
            const dumpHtml = await runChrome(url, `optimized-${mode}`);
            const dumpPath = join(runRoot, `chrome-optimized-${mode}.html`);

            await writeFile(dumpPath, dumpHtml);
            const document = await parseChromiumDump(dumpPath, mode);

            validateSuite(document, mode, `Chromium ${mode}`);

            if (
                document.runtime?.userAgent?.includes('HeadlessChrome') !== true ||
                document.memory?.gcBetweenSamples !== true
            ) {
                throw new Error(`Chromium ${mode}: userAgent или GC protocol mismatch`);
            }

            await writeRawResult(outputPath, document, provenance);
        }

        status.completed.push(`chromium:${mode}`);
        await persistStatus();
        console.log(
            `[${runId}] Chromium ${mode} завершён (${status.completed.length}/41)`,
        );
    }

    const churnOutputPath = join(resultsRoot, 'results-churn-node.json');

    status.current = 'churn:all-modes';
    await persistStatus();
    const churnLogPath = join(runRoot, 'churn.log');
    const churnLogHandle = await import('node:fs/promises').then(({ open }) => {
        return open(churnLogPath, 'w');
    });
    const churnChild = spawn(
        nodeExecutable,
        ['--expose-gc', 'bench/optimization/churn.mjs', '--output', churnOutputPath],
        {
            cwd: packageRoot,
            windowsHide: true,
            stdio: ['ignore', churnLogHandle.fd, churnLogHandle.fd],
        },
    );
    const [churnCode] = await once(churnChild, 'close');

    await churnLogHandle.close();

    if (churnCode !== 0) {
        throw new Error(`Churn suite завершился с code=${churnCode}`);
    }

    const churnDocument = JSON.parse(await readFile(churnOutputPath, 'utf8'));

    if (
        churnDocument.libraryVersion !== '0.4.0' ||
        churnDocument.results?.length !== 4 ||
        churnDocument.gcBetweenSamples !== true ||
        churnDocument.results.some((row) => {
            return (
                row.samples?.length !== 5 ||
                row.samples.some((sample) => {
                    return (
                        !Number.isFinite(sample.checksum) ||
                        !Number.isFinite(sample.elapsedMs)
                    );
                })
            );
        })
    ) {
        throw new Error('Churn: version, mode count или sample count mismatch');
    }

    await writeRawResult(churnOutputPath, churnDocument, provenance);
    status.completed.push('churn:all-modes');
    await persistStatus();
    console.log(`[${runId}] Churn 4 modes завершён`);

    const extraSeries = [
        {
            name: 'node-root',
            command: nodeExecutable,
            args: ['--expose-gc', 'bench/node.mjs'],
            outputPath: join(packageRoot, 'bench', 'results-node-win32.json'),
        },
        {
            name: 'node-doraku',
            command: nodeExecutable,
            args: ['--expose-gc', 'bench/doraku/node.mjs'],
            outputPath: join(packageRoot, 'bench', 'doraku', 'results-node-win32.json'),
        },
        {
            name: 'allocations-v8',
            command: nodeExecutable,
            args: ['--expose-gc', 'bench/allocations.mjs'],
            outputPath: join(packageRoot, 'bench', 'results-allocations-node-win32.json'),
        },
    ];

    for (const series of extraSeries) {
        status.current = series.name;
        await persistStatus();
        const stdoutPath = join(runRoot, `${series.name}.json`);
        const logPath = join(runRoot, `${series.name}.log`);

        await runToFiles(series.command, series.args, stdoutPath, logPath);
        const document = JSON.parse(await readFile(stdoutPath, 'utf8'));

        if (
            document.error ||
            document.ecsOptimizationError ||
            document.ecsBenchmarkError
        ) {
            throw new Error(`${series.name}: результат содержит ошибку`);
        }

        await writeRawResult(series.outputPath, document, provenance);
        status.completed.push(series.name);
        await persistStatus();
        console.log(`[${runId}] ${series.name} завершён (${status.completed.length}/41)`);
    }

    for (const series of [
        {
            name: 'chromium-root',
            path: '/bench/index.html',
            file: 'bench/results-chromium-win32.json',
        },
        {
            name: 'chromium-doraku',
            path: '/bench/doraku/index.html',
            file: 'bench/doraku/results-chromium-win32.json',
        },
    ]) {
        status.current = series.name;
        await persistStatus();
        const html = await runChrome(
            `http://127.0.0.1:${serverPort}${series.path}`,
            series.name,
        );
        const document = parseChromiumHtml(html, series.name);

        if (
            document.error ||
            document.ecsOptimizationError ||
            document.ecsBenchmarkError
        ) {
            throw new Error(`${series.name}: результат содержит ошибку`);
        }

        const outputPath = join(packageRoot, series.file);

        await writeRawResult(outputPath, document, provenance);
        status.completed.push(series.name);
        await persistStatus();
        console.log(`[${runId}] ${series.name} завершён (${status.completed.length}/41)`);
    }

    status.phase = 'completed';
    status.current = null;
    const completedAt = new Date();

    status.completedAt = completedAt.toISOString();
    await persistStatus();
    console.log(`[${runId}] Полное обновление завершено`);
} catch (error) {
    status.phase = 'failed';
    status.error = String(error?.stack ?? error);
    await persistStatus();
    console.error(`[${runId}] Ошибка: ${status.error}`);
    process.exitCode = 1;
} finally {
    server?.close();
}
