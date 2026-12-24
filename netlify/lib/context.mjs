import { getStore } from '@netlify/blobs';
import { live, service } from './dreamremnant.mjs';

export function production(context) {
  return live(context)
    ? service({
        env: process.env,
        fetch,
        store: getStore({ name: 'dreamremnant-readers', consistency: 'strong' }),
      })
    : null;
}
