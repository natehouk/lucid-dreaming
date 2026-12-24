import { createReadStream, readFileSync, statSync } from 'node:fs';
import { Readable } from 'node:stream';

const title = 'The-Last-Thing-I-Remember';
const types = { pdf: 'application/pdf', epub: 'application/epub+zip', mp3: 'audio/mpeg', md: 'text/markdown; charset=utf-8' };
export const files = [`${title}-and-Dream-Journal.pdf`, ...Object.keys(types).map((ext) => `${title}.${ext}`)];
const chapters = [2, 3, 4, 5, 6, 7];

// Every address a gated chapter or file has ever had.
export const paths = [
  ...chapters.flatMap((n) => [`/read/${n}`, `/read/${n}/`, `/read/${n}/index.html`]),
  ...files.map((name) => '/' + name),
];

// netlify.toml headers do not apply to functions.
const headers = {
  'Cache-Control': 'private, no-store',
  'Netlify-CDN-Cache-Control': 'no-store',
  Vary: 'Cookie',
  'X-Robots-Tag': 'noindex',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

// Files come from gated/, which build.py writes outside the published folder.
// `reads` is the only thing that opens them.
export function serve(request, reads, root = 'gated') {
  if (!['GET', 'HEAD'].includes(request.method))
    return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, HEAD' } });
  const pathname = new URL(request.url).pathname;
  const name = files.find((file) => pathname === '/' + file);
  const chapter = /^\/read\/([2-7])(?:\/(?:index\.html)?)?$/.exec(pathname)?.[1];
  const head = request.method === 'HEAD';
  const html = (file, status) =>
    new Response(head ? null : readFileSync(`${root}/${file}`), {
      status,
      headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' },
    });
  if (!name && !chapter) return new Response(null, { status: 404, headers });
  // 403 rather than 200, so no tool saves the signup page as a PDF.
  if (!reads) return html(chapter ? `gate/${chapter}.html` : 'gate/file.html', 403);
  if (chapter) return html(`read/${chapter}.html`, 200);

  const file = `${root}/files/${name}`;
  const { size } = statSync(file);
  const extension = name.split('.').pop();
  const common = {
    ...headers,
    'Accept-Ranges': 'bytes',
    'Content-Type': types[extension],
    // The library plays the audiobook in place.
    'Content-Disposition': `${extension === 'mp3' ? 'inline' : 'attachment'}; filename="${name}"`,
  };
  const body = (options) => (head ? null : Readable.toWeb(createReadStream(file, options)));
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '');
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
    if (start > end || start >= size)
      return new Response(null, {
        status: 416,
        headers: { ...common, 'Content-Range': `bytes */${size}` },
      });
    return new Response(body({ start, end }), {
      status: 206,
      headers: {
        ...common,
        'Content-Range': `bytes ${start}-${end}/${size}`,
        'Content-Length': String(end - start + 1),
      },
    });
  }
  return new Response(body(), {
    status: 200,
    headers: { ...common, 'Content-Length': String(size) },
  });
}
