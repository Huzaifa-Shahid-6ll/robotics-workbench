import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildBeautiful } from './build-beautiful.mjs';

export async function startBeautifulServer(port = 4173) {
  const root = resolve('artifacts/beautiful-ui');
  const files = { '/': ['index.html', 'text/html'], '/index.html': ['index.html', 'text/html'], '/catalog.js': ['catalog.js', 'text/javascript'], '/catalog.css': ['catalog.css', 'text/css'], '/agent-desktop.webp': ['agent-desktop.webp', 'image/webp'], '/THIRD-PARTY-NOTICES.txt': ['THIRD-PARTY-NOTICES.txt', 'text/plain'] };
  const server = createServer(async (request, response) => {
    const file = files[new URL(request.url, 'http://localhost').pathname];
    if (!file) { response.writeHead(404).end(); return; }
    try {
      const bytes = await readFile(join(root, file[0]));
      response.writeHead(200, { 'Content-Type': file[1], 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; font-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'" }).end(bytes);
    } catch { response.writeHead(500).end(); }
  });
  await new Promise((accept, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', accept); });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await buildBeautiful({ catalog: true });
  const server = await startBeautifulServer();
  console.log(`Beautiful UI catalog: http://127.0.0.1:${server.address().port}`);
}
