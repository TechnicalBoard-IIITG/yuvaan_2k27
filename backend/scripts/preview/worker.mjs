import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'node:http';

process.on('disconnect', () => process.exit());
const require = createRequire(join(process.cwd(), 'package.json'));
const app = require('next')({ dev: false, dir: process.cwd(), hostname: '127.0.0.1' });
await app.prepare();
const routes = new Set(JSON.parse(readFileSync('preview-routes.json', 'utf8')));
const handle = app.getRequestHandler();
const server = createServer((req, res) => {
  const path = req.url.split('?')[0].replace(/\/$/, '');
  if (/^\/events\/[^/]+$/.test(path) && !routes.has(path)) {
    res.statusCode = 404;
    return app.render404(req, res);
  }
  return handle(req, res);
});
server.listen(0, '127.0.0.1', () => process.send(server.address().port));
