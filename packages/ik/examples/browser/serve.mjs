import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const mimeTypes = new Map([
    ['.html', 'text/html; charset=utf-8'],
    ['.js', 'text/javascript; charset=utf-8'],
    ['.map', 'application/json; charset=utf-8'],
]);

const server = createServer((request, response) => {
    const requestPath = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
    const relativePath =
        requestPath === '/'
            ? 'examples/browser/index.html'
            : decodeURIComponent(requestPath.slice(1));
    const filePath = resolve(packageRoot, relativePath);

    if (filePath !== packageRoot && !filePath.startsWith(`${packageRoot}${sep}`)) {
        response.writeHead(403);
        response.end('Forbidden');

        return;
    }

    try {
        const file = statSync(filePath);

        if (!file.isFile()) {
            response.writeHead(404);
            response.end('Not found');

            return;
        }
    } catch {
        response.writeHead(404);
        response.end('Not found');

        return;
    }

    response.writeHead(200, {
        'content-type': mimeTypes.get(extname(filePath)) ?? 'application/octet-stream',
    });
    createReadStream(filePath)
        .pipe(response);
});

server.listen(4178, '127.0.0.1', () => {
    process.stdout.write('IK Canvas example at http://127.0.0.1:4178/\n');
});
