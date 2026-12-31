import { defineConfig } from 'vite';

const configDirectory = decodeURIComponent(new URL('.', import.meta.url).pathname)
    .replace(/^\/([A-Za-z]:)/, '$1');

export default defineConfig({
    root: configDirectory,
    server: {
        host: '127.0.0.1',
        port: 4179,
        strictPort: true,
    },
    build: {
        outDir: '../../dist/browser',
        emptyOutDir: true,
    },
});
