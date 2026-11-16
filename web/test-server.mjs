import { createServer } from 'node:http';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { once } from 'node:events';

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
/** Serve only built static files on loopback; never allow traversal or symlinks outside the build. */
export async function serveBuild(directory, transform = (_, body) => body, { port = 0, fixtureConfig = process.env.WEB_FIXTURE_CONFIG } = {}) {
  const root = realpathSync(directory);
  let configBytes;
  if (fixtureConfig) {
    configBytes = readFileSync(fixtureConfig);
    const config = JSON.parse(configBytes.toString());
    if (config.chainId !== 196 || !config.working || !Array.isArray(config.rpcs) || !config.rpcs.length || !config.rpcs.every((rpc) => /^http:\/\/127\.0\.0\.1:\d+$/.test(rpc))) throw new Error('Only a labelled localhost fixture config may be overridden');
  }
  const server = createServer((request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      if (pathname === '/config.json' && configBytes) {
        response.writeHead(200, { 'content-type': 'application/json' });
        return response.end(transform(resolve(root, 'config.json'), configBytes));
      }
      const candidate = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
      if (!candidate.startsWith(root + sep)) { response.writeHead(403); return response.end(); }
      const file = realpathSync(candidate);
      if (!file.startsWith(root + sep) || !statSync(file).isFile() || !types[extname(file)]) { response.writeHead(403); return response.end(); }
      const body = transform(file, readFileSync(file));
      response.writeHead(200, { 'content-type': types[extname(file)] }); response.end(body);
    } catch { response.writeHead(404); response.end(); }
  });
  server.listen(port, '127.0.0.1'); await once(server, 'listening');
  return server;
}
