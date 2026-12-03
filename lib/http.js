// Envolve cada rota da API: lê o corpo JSON, confere a origem, trata erros e responde em JSON.
import { Erro } from './db.js';

export function rota(metodos, fn) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      if (!metodos.includes(req.method)) throw new Erro(405, 'Método não permitido.');
      // Pedidos que alteram dados precisam vir do próprio site (proteção contra CSRF).
      const origem = req.headers.origin;
      if (req.method !== 'GET' && origem) {
        let host = ''; try { host = new URL(origem).host; } catch (e) {}
        if (host !== req.headers.host) throw new Erro(403, 'Origem não permitida.');
      }
      let corpo = req.body;
      if (typeof corpo === 'string') { try { corpo = JSON.parse(corpo || '{}'); } catch (e) { throw new Erro(400, 'Corpo inválido.'); } }
      const r = await fn({ req, res, corpo: corpo && typeof corpo === 'object' ? corpo : {}, q: req.query || {} });
      if (!res.headersSent) res.status(200).json(r ?? { ok: true });
    } catch (e) {
      const st = e instanceof Erro ? e.status : 500;
      if (st === 500) console.error(e);
      if (!res.headersSent) res.status(st).json({ erro: st === 500 && !(e instanceof Erro) ? 'Erro no servidor. Tente de novo.' : e.message, codigo: e.codigo || null });
    }
  };
}
export const texto = (v, max = 200) => String(v ?? '').trim().slice(0, max);
