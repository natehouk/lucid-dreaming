// Local site with the real functions and mocked Kit, Resend and storage.
//   node netlify/dev.mjs [port] [mode]   mode: public (default), off, preview
// Nothing leaves this machine. Emails are printed, never sent.
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { Readable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { paths, serve } from './lib/book.mjs';
import { path as api } from './lib/dreamremnant.mjs';
import { setup } from './mock.mjs';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.pdf': 'application/pdf',
};
const policy = /Content-Security-Policy = "(.+)"/.exec(readFileSync('netlify.toml', 'utf8'))[1];

export async function start({ port = 0, mode = 'public' } = {}) {
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const request = new Request(site + req.url, {
      method: req.method,
      headers: Object.entries(req.headers).filter(([name]) => name !== 'connection'),
      body: chunks.length ? Buffer.concat(chunks) : undefined,
    });
    const { pathname } = new URL(request.url);
    let response;
    if (pathname === api) {
      if (mode !== 'preview') response = await mock.service().request(request, '192.0.2.1');
      else if (req.method === 'GET')
        response = Response.json({ open: false, reader: false, preview: true });
      else response = new Response(null, { status: 503 });
    } else if (paths.includes(pathname))
      response = serve(request, mode !== 'preview' && mock.service().reads(request));
    if (response) {
      res.writeHead(response.status, Object.fromEntries(response.headers));
      return response.body ? Readable.fromWeb(response.body).on('error', () => res.destroy()).pipe(res) : res.end();
    }
    let file = join('dist', normalize(decodeURIComponent(pathname)));
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    const found = existsSync(file);
    if (!found) file = 'dist/404.html';
    res.writeHead(found ? 200 : 404, {
      'Content-Type': types[extname(file)] ?? 'application/octet-stream',
      'Content-Security-Policy': policy,
      'Cache-Control': 'no-cache',
    });
    createReadStream(file).pipe(res);
  });
  await new Promise((done) => server.listen(port, '127.0.0.1', done));
  const site = 'http://127.0.0.1:' + server.address().port;
  const mock = setup(mode === 'preview' ? 'public' : mode, { site, clock: Date.now });
  return { site, mock, close: () => new Promise((done) => (server.closeAllConnections(), server.close(done))) };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { site, mock } = await start({ port: Number(process.argv[2] ?? 18743), mode: process.argv[3] });
  console.log(site);
  let shown = 0;
  setInterval(() => {
    for (const message of [...mock.accepted.values()].slice(shown)) {
      shown++;
      console.log('\n' + message.text);
    }
  }, 500);
}
