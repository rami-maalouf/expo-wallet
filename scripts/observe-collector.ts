// local ios rehearsal collector. print only the three signals needed for verification.
import { gunzipSync } from 'node:zlib';

Bun.serve({
  hostname: '127.0.0.1',
  port: 4321,
  async fetch(request) {
    if (request.method !== 'POST') return new Response(null, { status: 405 });
    const bytes = Buffer.from(await request.arrayBuffer());
    const payload = (
      bytes[0] === 31 && bytes[1] === 139 ? gunzipSync(bytes) : bytes
    ).toString();
    const path = new URL(request.url).pathname;
    const signals = [
      'Transfer authorization timed out',
      'Issuer rejected card freeze',
      'query1.finance.yahoo.com',
    ];
    console.log(
      path,
      signals.filter((value) => payload.includes(value)).join(', '),
    );
    if (path.endsWith('/traces')) {
      const data = JSON.parse(payload);
      for (const resource of data.resourceSpans ?? [])
        for (const scope of resource.scopeSpans ?? []) {
          for (const span of scope.spans ?? [])
            console.log(
              span.name,
              span.status,
              span.attributes?.filter((a: { key: string }) =>
                [
                  'server.address',
                  'http.response.status_code',
                  'error.type',
                ].includes(a.key),
              ),
            );
        }
    }
    return Response.json({});
  },
});
