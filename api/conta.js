// "Minha conta": troca de senha, verificação em duas etapas, computadores confiáveis e sessões.
import { db, Erro } from '../lib/db.js';
import { rota, texto } from '../lib/http.js';
import {
  CFG, agora, sha, iguais, cod6, confereSenha, novaSenhaHash, senhaFraca, publico, sessao, criaSessao,
  b32, confereTotp, codigosRecuperacao, precisa2, registra, registraAtividade, email
} from '../lib/seguranca.js';
import crypto from 'node:crypto';

const dt = t => new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export default rota(['GET', 'POST'], async ({ req, res, corpo, q }) => {
  const ctx = await sessao(req), d = await db(), U = d.collection('usuarios'), u = ctx.u;
  const acao = req.method === 'GET' ? q.acao : corpo.acao;
  const exigeSenha = async () => { if (!(await confereSenha(u, corpo.senha))) { await registra('Senha atual errada ao alterar a conta', u.nome); throw new Erro(400, 'Senha incorreta.'); } };
  const atualizado = async () => publico(await U.findOne({ id: u.id }), ctx.cfg);

  if (acao === 'atividade') {
    const ev = await d.collection('seg').find({ u: u.nome }, { projection: { _id: 0 }, sort: { t: -1 }, limit: 6 }).toArray();
    return { usuario: publico(u, ctx.cfg), eventos: ev };
  }

  if (acao === 'trocarSenha') {
    // Na troca obrigatória (senha temporária) a pessoa acabou de digitar a senha; nas outras, pedimos a atual.
    if (!u.mustChange) await exigeSenha();
    const f = senhaFraca(corpo.nova, u); if (f) throw new Erro(400, f);
    if (await confereSenha(u, corpo.nova)) throw new Erro(400, 'A nova senha precisa ser diferente da atual.');
    await U.updateOne({ id: u.id }, { $set: { ...(await novaSenhaHash(corpo.nova)), mustChange: false }, $inc: { sv: 1 } });
    await d.collection('sessoes').deleteMany({ uid: u.id });
    await criaSessao(req, res, { ...u, sv: (u.sv || 0) + 1 });            // continua logado só neste navegador
    await registra('Alterou a própria senha (outras sessões encerradas)', u.nome); await registraAtividade('Alterou a própria senha', u.nome);
    await email(u.email, 'Sua senha foi alterada', `A senha da sua conta no ClinGest foi alterada em ${dt(agora())}.\nSe não foi você, fale com o suporte imediatamente.`);
    return { usuario: await atualizado() };
  }

  if (acao === 'totpInicio') {                       // gera o segredo e devolve o endereço para o QR code
    if (u.mfa) await exigeSenha();
    const segredo = b32(crypto.randomBytes(20));
    await U.updateOne({ id: u.id }, { $set: { totpPend: { s: segredo, exp: agora() + 15 * 60e3 } } });
    return { segredo, uri: `otpauth://totp/ClinGest:${encodeURIComponent(u.email)}?secret=${segredo}&issuer=ClinGest&digits=6&period=30` };
  }
  if (acao === 'totpAtivar') {
    const p = u.totpPend; if (!p || p.exp < agora()) throw new Erro(400, 'O tempo acabou. Feche e comece de novo.');
    const c = /^\d{6}$/.test(texto(corpo.cod, 6)) ? confereTotp(p.s, texto(corpo.cod, 6)) : 0;
    if (!c) throw new Erro(400, 'Código incorreto. Confira se o relógio do celular está certo e tente de novo.');
    const r = codigosRecuperacao(u.id);
    await U.updateOne({ id: u.id }, { $set: { mfa: 'totp', totp: p.s, totpUlt: c, rec: r.hashes }, $unset: { totpPend: '', mfaCod: '' } });
    await registra('Ativou a verificação em duas etapas (aplicativo autenticador)', u.nome);
    await email(u.email, 'Verificação em duas etapas ativada', 'A verificação em duas etapas foi ativada na sua conta (aplicativo autenticador).');
    return { codigos: r.codigos, usuario: await atualizado() };
  }

  if (acao === 'emailInicio') {
    if (u.mfa) await exigeSenha();
    if (agora() - (u.mfaCod?.env || 0) < 30e3) throw new Erro(429, 'Aguarde alguns segundos para pedir outro código.');
    const c = cod6();
    await U.updateOne({ id: u.id }, { $set: { mfaCod: { h: sha(c + u.id), exp: agora() + CFG.COD_VALIDADE, tent: 0, env: agora() } } });
    await email(u.email, 'Confirme seu e-mail no ClinGest', `Use o código ${c} para ativar a verificação em duas etapas. Ele vale por 10 minutos.`);
    return { ok: true };
  }
  if (acao === 'emailAtivar') {
    const m = u.mfaCod; if (!m || m.exp < agora()) throw new Erro(400, 'Código expirado. Feche e tente de novo.');
    if (!iguais(sha(texto(corpo.cod, 6) + u.id), m.h)) {
      if (m.tent + 1 >= CFG.COD_TENT) await U.updateOne({ id: u.id }, { $unset: { mfaCod: '' } }); else await U.updateOne({ id: u.id }, { $inc: { 'mfaCod.tent': 1 } });
      throw new Erro(400, 'Código incorreto.');
    }
    const r = codigosRecuperacao(u.id);
    await U.updateOne({ id: u.id }, { $set: { mfa: 'email', rec: r.hashes }, $unset: { mfaCod: '', totp: '', totpPend: '' } });
    await registra('Ativou a verificação em duas etapas (código por e-mail)', u.nome);
    await email(u.email, 'Verificação em duas etapas ativada', 'A verificação em duas etapas foi ativada na sua conta (código por e-mail).');
    return { codigos: r.codigos, usuario: await atualizado() };
  }

  if (acao === 'novosRec') {
    await exigeSenha(); if (!u.mfa) throw new Erro(400, 'Ative a verificação em duas etapas primeiro.');
    const r = codigosRecuperacao(u.id); await U.updateOne({ id: u.id }, { $set: { rec: r.hashes } });
    await registra('Gerou novos códigos de recuperação', u.nome);
    return { codigos: r.codigos, usuario: await atualizado() };
  }
  if (acao === 'desliga2') {
    await exigeSenha();
    if (precisa2(u, ctx.cfg)) throw new Erro(403, 'A verificação em duas etapas é obrigatória para a sua conta.');
    await U.updateOne({ id: u.id }, { $set: { mfa: null, rec: [], confia: [] }, $unset: { totp: '', totpUlt: '' } });
    await registra('Desativou a verificação em duas etapas', u.nome);
    await email(u.email, 'Verificação em duas etapas desativada', 'A verificação em duas etapas da sua conta foi desativada. Se não foi você, fale com o suporte.');
    return { usuario: await atualizado() };
  }
  if (acao === 'esquecerConf') {
    await U.updateOne({ id: u.id }, { $set: { confia: [] } }); await registra('Removeu os computadores confiáveis', u.nome);
    return { usuario: await atualizado() };
  }
  if (acao === 'encerrar') {
    const r = await d.collection('sessoes').deleteMany({ uid: u.id, _id: { $ne: ctx.sid } });
    await registra('Encerrou as outras sessões', u.nome);
    return { encerradas: r.deletedCount };
  }
  throw new Erro(400, 'Ação desconhecida.');
});
