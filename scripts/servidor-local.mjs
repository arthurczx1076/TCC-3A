// Servidor para testar no seu computador (npm run dev), imitando a Vercel:
// arquivos estáticos + as funções da pasta api/. Na Vercel este arquivo não é usado.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PORTA = +process.env.PORT || 3000;
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml', '.ico': 'image/x-icon' };
const ROTAS = new Set(['auth', 'conta', 'usuarios', 'dados', 'solicitacoes', 'emails']);

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) {
      const nome = url.pathname.slice(5).replace(/\/$/, '');
      if (!ROTAS.has(nome)) { res.writeHead(404); return res.end(); }
      let bruto = ''; for await (const p of req) { bruto += p; if (bruto.length > 4.5e6) break; }
      req.body = /json/.test(req.headers['content-type'] || '') && bruto ? JSON.parse(bruto) : bruto;
      req.query = Object.fromEntries(url.searchParams);
      res.status = c => { res.statusCode = c; return res; };
      res.json = o => { if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(o)); return res; };
      const mod = await import(pathToFileURL(join(RAIZ, 'api', nome + '.js')).href);
      return await mod.default(req, res);
    }
    let caminho = normalize(join(RAIZ, decodeURIComponent(url.pathname)));
    if (!caminho.startsWith(RAIZ) || /[\\/](lib|scripts|node_modules|\.env)/.test(caminho.slice(RAIZ.length))) { res.writeHead(404); return res.end(); }
    if ((await stat(caminho).catch(() => null))?.isDirectory()) caminho = join(caminho, 'index.html');
    const dados = await readFile(caminho);
    res.writeHead(200, { 'Content-Type': TIPOS[extname(caminho)] || 'application/octet-stream' }); res.end(dados);
  } catch (e) {
    if (e.code === 'ENOENT') { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Não encontrado'); }
    console.error(e); if (!res.headersSent) { res.writeHead(500); res.end('Erro'); }
  }
}).listen(PORTA, () => console.log(`ClinGest rodando em http://localhost:${PORTA}  (site: /clinica/  ·  sistema: /sistema/)`));
