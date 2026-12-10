import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import { createGateway } from '../scripts/local-gateway.mjs';

async function listen(server, t) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return server.address().port;
}

function echoServer(service) {
  return createServer((request, response) => {
    response.end(JSON.stringify({ service, url: request.url, host: request.headers.host }));
  });
}

test('gateway routes complete path segments and preserves the host, path and query', async t => {
  const apiPort = await listen(echoServer('api'), t);
  const sitePort = await listen(echoServer('site'), t);
  const gateway = createGateway({ apiPort, sitePort });
  const port = await listen(gateway, t);
  const host = '127.0.0.1:' + port;
  for (const [url, service] of [
    ['/admin', 'api'], ['/admin/users?page=2', 'api'], ['/api/v1?x=1', 'api'],
    ['/api/v1/events?q=a%2Fb', 'api'], ['/administrator', 'site'], ['/api/v10', 'site'],
    ['/', 'site'], ['/_next/static/chunks/site.js', 'site'],
  ]) {
    const response = await fetch('http://' + host + url);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { service, url, host });
  }
});
