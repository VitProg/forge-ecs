import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const port = Number(process.argv[2] ?? 8743);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new RangeError('Invalid port');
}

const mime = {
    '.html': 'text/html; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.map': 'application/json; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
};

/** The static loopback server is restricted to the TS package root, not the Unity repository. */
const server = createServer(async (request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, { Allow: 'GET, HEAD' });
        response.end();

        return;
    }

    try {
        const pathname = decodeURIComponent(
            new URL(request.url ?? '/', `http://127.0.0.1:${port}`).pathname,
        );

        if (pathname.includes('\0')) {
            throw new Error('Invalid path');
        }

        const target = resolve(
            root,
            `.${pathname === '/' ? '/bench/index.html' : pathname}`,
        );

        if (target !== root && !target.startsWith(root + sep)) {
            response.writeHead(403);
            response.end('Forbidden');

            return;
        }

        const data = await readFile(target);

        response.writeHead(200, {
            'Content-Type': mime[extname(target)] ?? 'application/octet-stream',
            'Cache-Control': 'no-store',
        });
        response.end(request.method === 'HEAD' ? undefined : data);
    } catch (error) {
        const missing =
            error &&
            typeof error === 'object' &&
            'code' in error &&
            (error.code === 'ENOENT' || error.code === 'EISDIR');

        response.writeHead(missing ? 404 : 400);
        response.end(missing ? 'Not found' : 'Invalid request');
    }
});

server.listen(port, '127.0.0.1', () => {
    return console.log(`StaticECS benchmark: http://127.0.0.1:${port}/bench/index.html`);
});
