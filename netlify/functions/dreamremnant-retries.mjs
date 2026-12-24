import { production } from '../lib/context.mjs';

export const config = { schedule: '*/5 * * * *' };

export default async function retries(_request, context) {
  try {
    await production(context)?.retry();
  } catch {
    console.error('dreamremnant_retry_unavailable');
  }
}
