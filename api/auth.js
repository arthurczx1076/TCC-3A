// Login, verificação em duas etapas, sessão, saída e recuperação de senha.
import { db, Erro } from '../lib/db.js';
import { rota, texto } from '../lib/http.js';
import {
  CFG, agora, sha, aleatorio, cod6, iguais, confereSenha, novaSenhaHash, senhaFraca, publico, config, lerCookies, poeCookie,
  criaSessao, encerraSessao, sessao, confereTotp, bloqueio, falhaLogin, liberaLogin, registra, registraAtividade, email, garanteAdmin, limite, ipDe
} from '../lib/seguranca.js';

const mascara = em => { const [a, b] = String(em).split('@'); return b ? a.slice(0, 2) + '•••@' + b : a.slice(0, 2) + '•••'; };
const dt = t => new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

async function enviaCodigoLogin(d, u, desafioId) {
  const c = cod6();
  await d.collection('desafios').updateOne({ _id: desafioId }, { $set: { cod: { h: sha(c + u.id), exp: agora() + CFG.COD_VALIDADE, tent: 0, env: agora() } } });
  await email(u.email, 'Seu código de acesso ao ClinGest', `Use o código ${c} para entrar. Ele vale por 10 minutos.\nSe não foi você, troque sua senha e avise o suporte.`);
}

async function entra(req, res, d, u, cfg) {
  await criaSessao(req, res, u);
  let dispTk = lerCookies(req).cg_d;
  if (!dispTk) { dispTk = aleatorio(18); poeCookie(req, res, 'cg_d', dispTk, 400 * 86400); }
  const h = sha(dispTk + u.id), novo = !(u.disps || []).includes(h);
  if (novo) {
    await d.collection('usuarios').updateOne({ id: u.id }, { $push: { disps: { $each: [h], $slice: -10 } } });
    if ((u.disps || []).length) await email(u.email, 'Novo acesso à sua conta', `Sua conta entrou no ClinGest em um computador ou navegador novo em ${dt(agora())}.\nSe não foi você, troque sua senha e avise o suporte.`);
  }
  await registra(novo ? 'Entrou no sistema (computador novo)' : 'Entrou no sistema', u.nome);
  await registraAtividade('Entrou no sistema', u.nome);
  return { usuario: publico(u, cfg) };
}

export default rota(['GET', 'POST'], async ({ req, res, corpo, q }) => {
  const d = await db(), acao = req.method === 'GET' ? q.acao : corpo.acao;

  if (acao === 'sessao') {                       // quem está logado (também mantém a sessão ativa)
    const ctx = await sessao(req, { opcional: true });
    return { usuario: ctx ? publico(ctx.u, ctx.cfg) : null, demo: process.env.CLINGEST_DEMO === '1' };
  }

  if (acao === 'login') {
    await garanteAdmin();
    const em = texto(corpo.email, 120).toLowerCase(), senha = String(corpo.senha || '').slice(0, 200);
    await limite('login:' + ipDe(req), 30, 10 * 60e3);
    const r = await bloqueio(em);
    if (r) throw new Erro(429, `Muitas tentativas. Tente de novo em ${Math.ceil(r / 1000)} segundos ou use "Esqueci minha senha".`, 'bloqueado');
    const u = await d.collection('usuarios').findOne({ email: em });
    if (!u || !(await confereSenha(u, senha))) {
      const b = await falhaLogin(em); await registra(`Tentativa de login com senha errada: ${em}`, 'sistema');
      throw new Erro(401, b.ate > agora() ? `Muitas tentativas. Acesso bloqueado por ${Math.ceil((b.ate - agora()) / 1000)} segundos.` : 'E-mail/usuário ou senha incorretos.', 'senha');
    }
    if (u.ativo === false) throw new Erro(403, 'Conta desativada. Procure o administrador.');
    if (corpo.medico && !u.prof) throw new Erro(403, 'Esta conta não está vinculada a um profissional. Procure o administrador.');
    await liberaLogin(em);
    const cfg = await config();
    // Computador confiável dispensa a segunda etapa por 30 dias.
    const conf = lerCookies(req)['cg_c_' + u.id];
    const confiavel = conf && (u.confia || []).some(c => c.h === sha(conf) && c.exp > agora());
    if (u.mfa && !confiavel) {
      const desafio = aleatorio(24), id = sha(desafio);
      await d.collection('desafios').insertOne({ _id: id, uid: u.id, tent: 0, exp: new Date(agora() + CFG.COD_VALIDADE) });
      if (u.mfa === 'email') await enviaCodigoLogin(d, u, id);
      return { etapa2: true, modo: u.mfa === 'email' ? 'email' : 'app', desafio, email: mascara(u.email) };
    }
    return entra(req, res, d, u, cfg);
  }

  if (acao === 'etapa2' || acao === 'reenviar') {
    const id = sha(String(corpo.desafio || '')), dz = await d.collection('desafios').findOne({ _id: id });
    if (!dz || dz.exp < new Date()) throw new Erro(401, 'O tempo para digitar o código acabou. Entre novamente.', 'desafio');
    const u = await d.collection('usuarios').findOne({ id: dz.uid });
    if (!u || u.ativo === false) throw new Erro(401, 'Entre novamente.', 'desafio');
    if (acao === 'reenviar') {
      if (agora() - (dz.cod?.env || 0) < 60e3) throw new Erro(429, 'Aguarde 1 minuto para pedir outro código.');
      await enviaCodigoLogin(d, u, id); return { ok: true };
    }
    const modo = corpo.modo, cod = texto(corpo.cod, 20).toUpperCase(); let ok = false;
    if (modo === 'app' && u.mfa === 'totp') {
      const c = /^\d{6}$/.test(cod) ? confereTotp(u.totp, cod, u.totpUlt || 0) : 0;
      if (c) { ok = true; await d.collection('usuarios').updateOne({ id: u.id }, { $set: { totpUlt: c } }); }
    } else if (modo === 'email') {
      const m = dz.cod;
      if (!m || m.exp < agora()) throw new Erro(400, 'Código expirado. Clique em "Reenviar código".');
      ok = iguais(sha(cod + u.id), m.h);
    } else if (modo === 'rec') {
      const h = sha((cod.includes('-') ? cod : cod.replace(/(.{4})/, '$1-')) + u.id);
      if ((u.rec || []).includes(h)) {
        ok = true; await d.collection('usuarios').updateOne({ id: u.id }, { $pull: { rec: h } });
        await registra('Usou um código de recuperação', u.nome);
        await email(u.email, 'Código de recuperação usado', `Um código de recuperação foi usado para entrar na sua conta. Restam ${(u.rec || []).length - 1}.`);
      }
    }
    if (!ok) {
      await registra('Código de verificação errado: ' + u.email, 'sistema');
      const tent = (dz.tent || 0) + 1;
      if (tent >= 5) { await d.collection('desafios').deleteOne({ _id: id }); await falhaLogin(u.email, 5); throw new Erro(401, 'Muitas tentativas de código. Entre novamente mais tarde.', 'desafio'); }
      await d.collection('desafios').updateOne({ _id: id }, { $set: { tent } });
      throw new Erro(400, 'Código incorreto. Confira e tente de novo.');
    }
    await d.collection('desafios').deleteOne({ _id: id });
    if (corpo.confia) {
      const tk = aleatorio(24);
      await d.collection('usuarios').updateOne({ id: u.id }, { $set: { confia: [...(u.confia || []).filter(c => c.exp > agora()), { h: sha(tk), exp: agora() + CFG.CONFIA }].slice(-10) } });
      poeCookie(req, res, 'cg_c_' + u.id, tk, CFG.CONFIA / 1000);
      await registra('Marcou um computador como confiável', u.nome);
    }
    return entra(req, res, d, await d.collection('usuarios').findOne({ id: u.id }), await config());
  }

  if (acao === 'sair') {
    const ctx = await sessao(req, { opcional: true });
    if (ctx) await registra(corpo.motivo === 'inatividade' ? 'Saiu por inatividade' : 'Saiu do sistema', ctx.u.nome);
    await encerraSessao(req, res); return { ok: true };
  }

  if (acao === 'esqueci') {                       // resposta sempre igual, exista ou não o e-mail
    await garanteAdmin();
    await limite('esqueci:' + ipDe(req), 10, 15 * 60e3);
    const em = texto(corpo.email, 120).toLowerCase(), u = await d.collection('usuarios').findOne({ email: em, ativo: { $ne: false } });
    if (u) {
      const c = cod6();
      await d.collection('usuarios').updateOne({ id: u.id }, { $set: { rst: { h: sha(c + u.id), exp: agora() + CFG.COD_VALIDADE, tent: 0 } } });
      await email(u.email, 'Código para redefinir sua senha', `Seu código é ${c}. Ele vale por 10 minutos e só pode ser usado uma vez.\nSe não foi você que pediu, ignore esta mensagem: sua senha continua a mesma.`);
      await registra('Pediu código de redefinição de senha', u.nome);
    }
    return { ok: true };
  }

  if (acao === 'redefinir') {
    const em = texto(corpo.email, 120).toLowerCase(), u = await d.collection('usuarios').findOne({ email: em, ativo: { $ne: false } }), r = u?.rst;
    if (!r || r.exp < agora()) throw new Erro(400, 'Código inválido ou expirado. Peça outro código.');
    if (!iguais(sha(texto(corpo.cod, 6) + u.id), r.h)) {
      if (r.tent + 1 >= CFG.COD_TENT) { await d.collection('usuarios').updateOne({ id: u.id }, { $unset: { rst: '' } }); throw new Erro(400, 'Código bloqueado após 5 tentativas. Peça outro código.'); }
      await d.collection('usuarios').updateOne({ id: u.id }, { $inc: { 'rst.tent': 1 } }); throw new Erro(400, 'Código incorreto.');
    }
    const f = senhaFraca(corpo.nova, u); if (f) throw new Erro(400, f);
    await d.collection('usuarios').updateOne({ id: u.id }, { $set: { ...(await novaSenhaHash(corpo.nova)), mustChange: false }, $inc: { sv: 1 }, $unset: { rst: '' } });
    await d.collection('sessoes').deleteMany({ uid: u.id });
    await liberaLogin(em);
    await registra('Redefiniu a senha com código por e-mail (sessões encerradas)', u.nome);
    await email(u.email, 'Sua senha foi alterada', `A senha da sua conta foi redefinida em ${dt(agora())}.\nSe não foi você, fale com o suporte imediatamente.`);
    return { ok: true };
  }

  throw new Erro(400, 'Ação desconhecida.');
});
