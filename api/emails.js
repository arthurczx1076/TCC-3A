// E-mails: caixa simulada (só no modo demonstração) e envio de lembrete de consulta.
import { db, Erro } from '../lib/db.js';
import { rota, texto } from '../lib/http.js';
import { sessao, exigePronto, pode, email, modoDemo, registraAtividade, limite, ipDe } from '../lib/seguranca.js';

export default rota(['GET', 'POST'], async ({ req, corpo, q }) => {
  const d = await db();
  if (req.method === 'GET') {
    // ATENÇÃO: a caixa simulada mostra códigos de acesso. Ela só funciona com CLINGEST_DEMO=1 (apresentação do TCC).
    if (!modoDemo()) throw new Erro(404, 'Caixa de e-mails simulada desativada.');
    await limite('caixa:' + ipDe(req), 60, 10 * 60e3);
    const para = texto(q.para, 120).toLowerCase(), ctx = await sessao(req, { opcional: true });
    if (!para && !ctx?.u.admin) throw new Erro(400, 'Informe o e-mail.');
    const filtro = para ? { para } : {};
    return { emails: await d.collection('emails').find(filtro, { projection: { _id: 0, expira: 0 }, sort: { t: -1 }, limit: 20 }).toArray() };
  }
  const ctx = await sessao(req); exigePronto(ctx);
  if (corpo.acao !== 'lembrete') throw new Erro(400, 'Ação desconhecida.');
  if (!pode(ctx.u, 'at')) throw new Erro(403, 'Você não tem permissão para esta ação.', 'sem-permissao');
  const c = await d.collection('consultas').findOne({ id: texto(corpo.consulta, 64) });
  const p = c && await d.collection('clientes').findOne({ id: c.cliente });
  if (!p?.email) throw new Erro(400, 'Este paciente não tem e-mail cadastrado.');
  const clinica = texto(process.env.CLINGEST_CLINICA || 'a clínica', 80), dataBR = c.data.split('-').reverse().join('/');
  const enviado = await email(p.email, 'Lembrete de consulta', `Olá, ${p.nome.split(' ')[0]}! Lembrete da sua consulta em ${clinica} em ${dataBR} às ${c.hora}.\nPara remarcar, responda este e-mail ou ligue para a clínica.`);
  await d.collection('consultas').updateOne({ id: c.id }, { $set: { lembrete: Date.now() } });
  await registraAtividade('Enviou lembrete de consulta', ctx.u.nome);
  return { ok: true, enviado };
});
