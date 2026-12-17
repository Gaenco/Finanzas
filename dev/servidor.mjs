// Servidor local sin dependencias: node dev/servidor.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { correoCompra, crearSimulador } from './simulador.mjs';

const RAIZ = fileURLToPath(new URL('../docs', import.meta.url));
const PUERTO = Number(process.env.PORT) || 5173;
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

// Dos compras de ejemplo: una con categoría deducible y otra por revisar.
const simulador = crearSimulador('prueba', [
  correoCompra({ monto: '42.00', comercio: 'CINEPOLIS WEB 50377' }),
  correoCompra({ monto: '18.35', comercio: 'COMERCIAL LA ESQUINA 112', minutos: 90 }),
]);
simulador.contexto.activarCorreos();

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');

  if (pathname === '/api' && req.method === 'POST') {
    const partes = [];
    for await (const parte of req) partes.push(parte);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(simulador.publicar(Buffer.concat(partes).toString('utf8')));
    return;
  }

  try {
    const ruta = normalize(join(RAIZ, pathname === '/' ? 'index.html' : decodeURIComponent(pathname)));
    if (!ruta.startsWith(RAIZ + sep)) throw new Error('Ruta no permitida');
    const contenido = await readFile(ruta);
    res.writeHead(200, { 'Content-Type': TIPOS[extname(ruta)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(contenido);
  } catch {
    res.writeHead(404).end('No encontrado');
  }
}).listen(PUERTO, 'localhost', () => {
  console.log(`App:            http://localhost:${PUERTO}`);
  console.log(`API simulada:   http://localhost:${PUERTO}/api   (clave: prueba)`);
});
