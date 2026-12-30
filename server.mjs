import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');
const PORT = Number(process.env.PORT || 4173);
const DELTA_HOST = 'api.india.delta.exchange';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const server = http.createServer((req, res) => {
  const reqUrl = req.url || '/';

  // Proxy /api/delta/* -> https://api.india.delta.exchange/*
  if (reqUrl.startsWith('/api/delta/')) {
    const upstreamPath = reqUrl.replace(/^\/api\/delta/, '');
    let settled = false;

    const sendError = (status, message) => {
      if (settled || res.headersSent || res.writableEnded) return;
      settled = true;
      try {
        res.writeHead(status, {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
          'Access-Control-Allow-Origin': '*',
        });
        res.end(JSON.stringify({ success: false, error: message }));
      } catch {
        // client already disconnected
      }
    };

    const proxyReq = https.request(
      {
        hostname: DELTA_HOST,
        path: upstreamPath,
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'DeltaGEXTerminal/1.0',
        },
        timeout: 20000,
      },
      (proxyRes) => {
        if (settled || res.headersSent || res.writableEnded) {
          proxyRes.resume();
          return;
        }
        settled = true;
        res.writeHead(proxyRes.statusCode || 502, {
          'Content-Type': proxyRes.headers['content-type'] || 'application/json',
          'Cache-Control': 'no-store',
          'Access-Control-Allow-Origin': '*',
        });
        proxyRes.on('error', () => {
          try { res.end(); } catch { /* ignore */ }
        });
        proxyRes.pipe(res);
      }
    );

    proxyReq.on('error', (err) => {
      sendError(502, err.message);
    });
    proxyReq.on('timeout', () => {
      proxyReq.destroy();
      sendError(504, 'Upstream timeout');
    });
    req.on('aborted', () => {
      proxyReq.destroy();
    });
    res.on('error', () => {
      proxyReq.destroy();
    });
    proxyReq.end();
    return;
  }

  // Static files with SPA fallback
  const safePath = path.normalize(reqUrl.split('?')[0]).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(DIST_DIR, safePath === '/' ? 'index.html' : safePath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Delta GEX Terminal running at http://localhost:${PORT}`);
});
