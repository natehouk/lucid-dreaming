import { production } from '../lib/context.mjs';

// The only signup path. A new API version always means a new path.
export const config = { path: '/api/v1/dreamremnant' };

export default async function handler(request, context) {
  try {
    const service = production(context);
    // Reply first and deliver afterwards, so timing does not reveal readers.
    // The scheduled worker picks up anything this invocation cannot finish.
    const defer = (run) => void context.waitUntil?.(run());
    if (service) return await service.request(request, context.ip, defer);
    // Deploy previews show the form for review but never accept an address.
    if (request.method === 'GET')
      return Response.json(
        { open: false, reader: false, preview: context?.deploy?.context === 'deploy-preview' },
        { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } },
      );
  } catch {
    console.error('dreamremnant_unavailable');
  }
  return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } });
}
