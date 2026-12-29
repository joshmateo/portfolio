import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PORT = Number(process.env.PW_PORT || 4173);
const HOST = '127.0.0.1';
const DEV_AUTHOR = process.env.DEV_AUTHOR === '1';
const AUTHOR_LAB_SLUGS = new Set(['sculpt', 'glitch', 'optics']);
const MAX_SPECIMEN_BYTES = 256 * 1024;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

const server = http.createServer((req, res) => {
  // Resolve dist/ freshly on every request so atomic dist-next -> dist swaps never read a stale inode
  const distDir = path.join(ROOT, 'dist');
  const reqUrl = new URL(req.url || '/', `http://${HOST}:${PORT}`);

  // Local-only authoring API (strictly bound to 127.0.0.1; write endpoint active only when dev.mjs sets DEV_AUTHOR=1)
  if (reqUrl.pathname === '/__lab-specimens/status' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ author: DEV_AUTHOR }));
    return;
  }
  if (DEV_AUTHOR && reqUrl.pathname.startsWith('/__lab-specimens/')) {
    const action = reqUrl.pathname.slice('/__lab-specimens/'.length);
    if (req.method === 'POST' && AUTHOR_LAB_SLUGS.has(action)) {
      // CSRF defense (CWE-352): require matching local Origin and custom header that HTML forms cannot send
      const expectedOrigin = `http://${HOST}:${PORT}`;
      const altOrigin = `http://localhost:${PORT}`;
      const origin = String(req.headers.origin || '');
      const authorHeader = String(req.headers['x-labs-author'] || '');
      if ((origin !== expectedOrigin && origin !== altOrigin) || authorHeader !== '1') {
        res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Forbidden' }));
        return;
      }

      const chunks = [];
      let totalBytes = 0;
      let tooLarge = false;
      req.on('data', (chunk) => {
        if (tooLarge) return;
        totalBytes += chunk.length;
        if (totalBytes > MAX_SPECIMEN_BYTES) {
          tooLarge = true;
          chunks.length = 0;
          res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8', Connection: 'close' });
          res.end(JSON.stringify({ error: 'Payload too large' }), () => {
            req.destroy();
          });
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        if (tooLarge) return;
        try {
          const body = Buffer.concat(chunks).toString('utf8');
          const parsed = JSON.parse(body);
          if (!Array.isArray(parsed)) {
            res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ error: 'Expected JSON array of specimens' }));
            return;
          }
          const formatted = `${JSON.stringify(parsed, null, 2)}\n`;
          const srcFile = path.join(ROOT, 'src', 'labs', action, 'specimens.json');
          const distFile = path.join(distDir, 'labs', action, 'specimens.json');
          fs.writeFileSync(srcFile, formatted, 'utf8');
          if (fs.existsSync(path.dirname(distFile))) {
            fs.writeFileSync(distFile, formatted, 'utf8');
          }
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: true, count: parsed.length }));
        } catch {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Invalid JSON body' }));
        }
      });
      return;
    }
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Not found' }));
    return;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(reqUrl.pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }
  let rel = decodedPath.replace(/^\/+/, '');
  if (!rel || rel.endsWith('/')) rel = path.join(rel, 'index.html');

  const candidate = path.resolve(distDir, rel);
  if (!candidate.startsWith(distDir + path.sep) && candidate !== distDir) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  let filePath = candidate;
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }

  if (!fs.existsSync(filePath)) {
    const notFound = path.join(distDir, '404.html');
    if (fs.existsSync(notFound)) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      fs.createReadStream(notFound).pipe(res);
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-store',
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`Serving dist/ dynamically on http://${HOST}:${PORT}`);
});
