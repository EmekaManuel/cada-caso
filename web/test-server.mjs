import { createServer } from 'node:http';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { once } from 'node:events';

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
/** Serve only built static files on loopback; never allow traversal or symlinks outside the build. */
export async function serveBuild(directory, transform = (_, body) => body) {
  const root = realpathSync(directory);
  const server = createServer((request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      const candidate = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
      if (!candidate.startsWith(root + sep)) { response.writeHead(403); return response.end(); }
      const file = realpathSync(candidate);
      if (!file.startsWith(root + sep) || !statSync(file).isFile() || !types[extname(file)]) { response.writeHead(403); return response.end(); }
      const body = transform(file, readFileSync(file));
      response.writeHead(200, { 'content-type': types[extname(file)] }); response.end(body);
    } catch { response.writeHead(404); response.end(); }
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  return server;
}
