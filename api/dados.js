// Leitura e gravação dos dados da clínica, com as permissões de cada setor conferidas no servidor.
import { db, Erro } from '../lib/db.js';
import { rota } from '../lib/http.js';
import { publico, sessao, exigePronto } from '../lib/seguranca.js';
import { leTudo, gravaMudancas } from '../lib/regras.js';

export default rota(['GET', 'POST'], async ({ req, corpo }) => {
  const ctx = await sessao(req); exigePronto(ctx);
  const d = await db(), u = ctx.u;

  if (req.method === 'GET') {
    const colecoes = await leTudo(d, u);
    const todos = await d.collection('usuarios').find({}, { projection: { _id: 0 } }).toArray();
    return {
      usuario: publico(u, ctx.cfg),
      config: { meta: ctx.cfg.meta || 15000, exige2fa: ctx.cfg.exige2fa !== false },
      // Lista completa só para o administrador; os demais recebem apenas o nome de quem administra (tela de ajuda).
      usuarios: u.admin ? todos.map(x => publico(x, ctx.cfg)) : todos.filter(x => x.admin).map(x => ({ id: x.id, nome: x.nome, admin: true })),
      alertasSeg: u.admin ? await d.collection('alertas').find({ t: { $gt: Date.now() - 7 * 864e5 } }, { projection: { _id: 0 }, sort: { t: -1 }, limit: 20 }).toArray() : [],
      colecoes
    };
  }

  const n = await gravaMudancas(d, u, corpo.ops || []);
  if (corpo.config && typeof corpo.config === 'object') {
    if (!u.admin) throw new Erro(403, 'Só o administrador altera as configurações.', 'sem-permissao');
    const meta = Number(corpo.config.meta);
    if (meta > 0 && meta < 1e9) await d.collection('config').updateOne({ _id: 'geral' }, { $set: { meta } }, { upsert: true });
  }
  return { ok: true, alteracoes: n };
});
