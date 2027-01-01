import * as esbuild from 'esbuild';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const isDev = process.argv.includes('--dev');
const PORT = Number(process.env.PORT ?? 5173);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon'
};

const buildOptions = {
  entryPoints: [path.join(ROOT, 'src', 'main.ts')],
  bundle: true,
  format: 'iife',
  target: ['es2022'],
  outfile: path.join(ROOT, 'assets', 'app.js'),
  sourcemap: isDev,
  minify: !isDev,
  logLevel: 'info'
};

async function run() {
  fs.mkdirSync(path.join(ROOT, 'assets'), { recursive: true });

  if (!isDev) {
    await esbuild.build(buildOptions);
    console.log('Built assets/app.js successfully.');
    return;
  }

  const ctx = await esbuild.context(buildOptions);
  await ctx.watch();

  const server = http.createServer((req, res) => {
    const rawUrl = req.url ?? '/';
    const cleanUrl = rawUrl.split('?')[0] ?? '/';
    const relPath = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
    const filePath = path.resolve(ROOT, relPath);

    if (!filePath.startsWith(ROOT)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    fs.readFile(filePath, (err, content) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
        'Cache-Control': 'no-cache'
      });
      res.end(content);
    });
  });

  server.listen(PORT, '127.0.0.1', () => {
    console.log(`ChalkForge dev server running at http://127.0.0.1:${PORT}`);
  });
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
