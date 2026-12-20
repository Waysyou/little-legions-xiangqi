import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const root = path.resolve(fileURLToPath(new URL('../dist/', import.meta.url)));
const portArg = process.argv.find(arg => arg.startsWith('--port='));
const port = portArg ? Number(portArg.slice(7)) : 5178;
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid port');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.glb': 'model/gltf-binary' };
const server = http.createServer(async (request, response) => {
  try {
    let name = decodeURIComponent(new URL(request.url, `http://127.0.0.1:${port}`).pathname);
    if (name === '/') name = '/index.html';
    const filename = path.resolve(root, '.' + name);
    if (filename !== root && !filename.startsWith(root + path.sep)) { response.writeHead(403); response.end('Forbidden'); return; }
    const info = await stat(filename);
    if (!info.isFile()) throw new Error('Not a file');
    const content = await readFile(filename);
    response.writeHead(200, { 'Content-Type': mime[path.extname(filename)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' }); response.end(content);
  } catch { response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); response.end('Not found'); }
});
function openGame() {
  if (process.argv.includes('--no-open')) return;
  if (process.platform === 'win32') spawn('cmd', ['/c', 'start', '', `http://127.0.0.1:${port}/`], { windowsHide: true, stdio: 'ignore' }).unref();
}
server.on('error', error => {
  if (error.code === 'EADDRINUSE') { console.log(`Port ${port} is already active. Opening the existing game window.`); openGame(); }
  else { console.error(error.message); process.exitCode = 1; }
});
server.listen(port, '127.0.0.1', () => { console.log(`Little Legions: http://127.0.0.1:${port}/`); console.log('Keep this window open while playing. Ctrl+C closes the server.'); openGame(); });
