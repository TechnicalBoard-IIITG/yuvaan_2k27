import 'dotenv/config';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { attachPublisher } from './preview/runtime.mjs';
import httpProxy from 'http-proxy';

export function createGateway({ apiPort, sitePort }) {
  const publicPort = typeof sitePort === 'function' ? sitePort : () => sitePort;
  const proxy = httpProxy.createProxyServer({ prependPath: false });
  function upstream(request) {
    const path = request.url.split('?')[0];
    const api = /^\/(?:api\/v1|admin)(?:\/|$)/.test(path);
    const port = api ? apiPort : publicPort(request.url);
    return { target: 'http://127.0.0.1:' + port };
  }

  const server = createServer((request, response) => {
    proxy.web(request, response, upstream(request), () => {
      if (response.headersSent) {
        response.destroy();
        return;
      }
      response.writeHead(502, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
      response.end('Local upstream unavailable');
    });
  });
  server.on('upgrade', (request, socket, head) => {
    proxy.ws(request, socket, head, upstream(request), () => socket.destroy());
  });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const origin = new URL(process.env.FRONTEND_URL || 'http://localhost:3000');
  if (origin.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(origin.hostname)) {
    throw new Error('FRONTEND_URL must be a local HTTP origin for the local gateway.');
  }
  let publicPort = () => 3001;
  const server = createGateway({ apiPort: process.env.PORT || 8080, sitePort: url => publicPort(url) });
  server.listen(Number(origin.port || 80), '127.0.0.1', async () => {
    publicPort = await attachPublisher(server, 3001);
    console.log('Local festival gateway listening at ' + origin.origin);
  });
}
