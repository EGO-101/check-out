// @ts-check
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, join, resolve } from 'node:path';

const args = process.argv.slice(2);
const root = resolve(args.find(arg => !arg.startsWith('--')) ?? 'dist/checker');
const lan = args.includes('--lan');
const port = Number(process.env.CHECKOUT_CHECKER_PORT ?? 5180);
const mime = {
  '.css': 'text/css; charset=utf-8',
  '.gz': 'application/gzip',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.webp': 'image/webp',
};

await stat(join(root, 'index.html'));
const server = createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  const pathname = (req.url ?? '/').split('?')[0];
  if (!pathname.startsWith('/')) { res.writeHead(404).end(); return; }
  const parts = pathname === '/' ? ['index.html'] : pathname.slice(1).split('/');
  if (parts.some(part => !/^[\w-][\w.-]*$/.test(part) || part.endsWith('.'))) {
    res.writeHead(404).end();
    return;
  }
  const file = join(root, ...parts);
  const contentType = mime[extname(file)];
  const info = contentType ? await stat(file).catch(() => null) : null;
  if (!info?.isFile()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': info.size,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-cache',
  });
  if (req.method === 'HEAD') res.end();
  else createReadStream(file).on('error', () => res.destroy()).pipe(res);
});

server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
  const address = server.address();
  if (!address || typeof address === 'string') return;
  console.log(`Kompyuter: http://127.0.0.1:${address.port}/`);
  if (!lan) return;
  for (const iface of Object.values(networkInterfaces()).flat()) {
    if (iface?.family === 'IPv4' && !iface.internal) {
      console.log(`Telefon (bir Wi-Fi): http://${iface.address}:${address.port}/`);
    }
  }
});
