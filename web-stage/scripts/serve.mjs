import { readFile } from 'node:fs/promises';
import http from 'node:http';
const html = new URL('../dist/index.html', import.meta.url);
http.createServer(async (req, res) => {
  if (req.url === '/favicon.ico') { res.writeHead(204); return res.end(); }
  try { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(await readFile(html)); }
  catch { res.writeHead(500); res.end('Run npm run build first'); }
}).listen(4173, '127.0.0.1', () => console.log('Disc stage http://127.0.0.1:4173'));
