import { mac } from './ledger.mjs';

// One atomically replaced rolling hour: 100 requests in total, 10 per client
// and 3 per address. Only keyed hashes are stored.
const hour = 3600000;
export async function admit({ store, secret, now }, ip, id) {
  const client = mac(secret, 'client/' + ip);
  const who = mac(secret, 'admission/' + id);
  for (let attempt = 0; attempt < 8; attempt++) {
    // Spread out simultaneous visitors who lost the same write.
    if (attempt) await new Promise((done) => setTimeout(done, Math.random() * 40 * attempt));
    const at = now();
    const row = await store.getWithMetadata('admission', { type: 'json' });
    const recent = row ? row.data.filter((item) => item.at > at - hour) : [];
    if (
      recent.length >= 100 ||
      recent.filter((item) => item.client === client).length >= 10 ||
      recent.filter((item) => item.who === who).length >= 3
    )
      return false;
    const result = await store.setJSON(
      'admission',
      [...recent, { who, client, at }],
      row ? { onlyIfMatch: row.etag } : { onlyIfNew: true },
    );
    if (result.modified) return true;
  }
  throw Error('admission contention');
}
