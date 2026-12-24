// Never act on a record that is not exactly the address that asked.
export function known(row, address) {
  if (
    !Number.isSafeInteger(row?.id) ||
    row.id <= 0 ||
    !row.state ||
    row.email_address?.toLowerCase() !== address
  )
    throw Error('kit mismatch');
  return row;
}

// Any thrown error is retried with backoff. Only event names are ever logged.
export function providers(env, fetch) {
  const request = (url, method, headers, body) =>
    fetch(url, {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(4000),
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
  async function kit(path, method = 'GET', body) {
    const response = await request(
      'https://api.kit.com/v4' + path,
      method,
      { 'X-Kit-Api-Key': env.KIT_API_KEY },
      body,
    );
    if (response.status === 404 && method !== 'POST') return null;
    if (!response.ok) throw Error('kit');
    return response.status === 204 ? null : response.json();
  }
  return {
    async lookup(address) {
      const query = new URLSearchParams({ status: 'all', email_address: address });
      const { subscribers, pagination } = (await kit('/subscribers?' + query)) ?? {};
      if (!Array.isArray(subscribers) || pagination?.has_next_page !== false || subscribers.length > 1)
        throw Error('kit ambiguous');
      return subscribers.length ? known(subscribers[0], address) : null;
    },
    // An upsert that cannot change the state of an existing subscriber.
    create: async (address) =>
      known(
        (await kit('/subscribers', 'POST', { email_address: address, state: 'active' })).subscriber,
        address,
      ),
    tag: (id, tag) => kit('/tags/' + tag + '/subscribers/' + id, 'POST', {}),
    untag: (id, tag) => kit('/tags/' + tag + '/subscribers/' + id, 'DELETE'),
    // True once Resend holds the message, false if it refused it for good.
    async send(message, key) {
      const response = await request(
        'https://api.resend.com/emails',
        'POST',
        { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Idempotency-Key': key },
        message,
      );
      const body = await response.json().catch(() => ({}));
      if (response.ok && body.id) return true;
      // The key was already accepted with an earlier version of the template.
      if (response.status === 409 && body.name === 'invalid_idempotent_request') return true;
      if ([400, 422].includes(response.status)) return false;
      throw Error('resend');
    },
  };
}
