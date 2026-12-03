// Gerenciamento de usuários (só administrador).
import { db, Erro } from '../lib/db.js';
import { rota, texto } from '../lib/http.js';
import { uid, publico, sessao, exigePronto, novaSenhaHash, senhaTemporaria, registra, registraAtividade, email } from '../lib/seguranca.js';

const SETORES = ['at', 'rh', 'fin'];

export default rota(['POST'], async ({ req, corpo }) => {
  const ctx = await sessao(req); exigePronto(ctx);
  if (!ctx.u.admin) throw new Erro(403, 'Só o administrador gerencia usuários.', 'sem-permissao');
  const d = await db(), U = d.collection('usuarios'), eu = ctx.u, acao = corpo.acao;
  const alvo = async () => { const x = await U.findOne({ id: texto(corpo.id, 64) }); if (!x) throw new Erro(404, 'Usuário não encontrado.'); return x; };
  const lista = async () => (await U.find({}).toArray()).map(x => publico(x, ctx.cfg));

  if (acao === 'criar' || acao === 'editar') {
    const nome = texto(corpo.nome, 80), cargo = texto(corpo.cargo, 60), prof = texto(corpo.prof, 64);
    const perm = (Array.isArray(corpo.perm) ? corpo.perm : []).filter(s => SETORES.includes(s));
    if (nome.length < 2) throw new Erro(400, 'Informe o nome.');
    if (prof && !(await d.collection('funcionarios').findOne({ id: prof }))) throw new Erro(400, 'Profissional vinculado não encontrado.');
    if (acao === 'editar') {
      const x = await alvo();
      await U.updateOne({ id: x.id }, { $set: { nome, cargo, prof, ...(x.admin ? {} : { perm }) } });
      await registraAtividade('Editou o usuário ' + nome, eu.nome);
      return { usuarios: await lista() };
    }
    const em = texto(corpo.email, 120).toLowerCase();
    if (!em || /\s/.test(em)) throw new Erro(400, 'Informe um e-mail ou usuário sem espaços.');
    if (await U.findOne({ email: em })) throw new Erro(400, 'Este e-mail/usuário já existe.');
    const senha = senhaTemporaria();
    const n = { id: uid(), nome, email: em, cargo, prof, admin: false, perm, ativo: true, mustChange: true, sv: 0, ...(await novaSenhaHash(senha)) };
    await U.insertOne(n);
    await registraAtividade('Cadastrou o usuário ' + nome, eu.nome); await registra('Cadastrou o usuário ' + nome, eu.nome);
    await email(em, 'Bem-vindo ao ClinGest', `Olá, ${nome.split(' ')[0]}! Sua conta no ClinGest foi criada por ${eu.nome}.\nUsuário: ${em}\nPara criar a sua senha, abra a tela de login, clique em "Esqueci minha senha" e informe este e-mail. Você também pode usar a senha temporária entregue pelo administrador.`);
    return { usuarios: await lista(), credenciais: { email: em, senha } };      // a senha temporária só aparece agora
  }

  if (acao === 'redefinirSenha') {
    const x = await alvo(), senha = senhaTemporaria();
    await U.updateOne({ id: x.id }, { $set: { ...(await novaSenhaHash(senha)), mustChange: true }, $inc: { sv: 1 } });
    await d.collection('sessoes').deleteMany({ uid: x.id });
    await registraAtividade('Redefiniu a senha de ' + x.nome, eu.nome); await registra('Redefiniu a senha de ' + x.nome + ' (sessões encerradas)', eu.nome);
    await email(x.email, 'Sua senha foi redefinida', 'O administrador redefiniu a sua senha. Use a senha temporária entregue por ele, que deverá ser trocada no primeiro acesso.');
    return { usuarios: await lista(), credenciais: { email: x.email, senha } };
  }

  if (acao === 'alternar') {
    const x = await alvo(); if (x.admin) throw new Erro(400, 'O administrador principal não pode ser desativado.');
    const ativo = x.ativo === false;
    await U.updateOne({ id: x.id }, { $set: { ativo } }); if (!ativo) await d.collection('sessoes').deleteMany({ uid: x.id });
    await registraAtividade((ativo ? 'Reativou ' : 'Desativou ') + x.nome, eu.nome); await registra((ativo ? 'Reativou o usuário ' : 'Desativou o usuário ') + x.nome, eu.nome);
    return { usuarios: await lista() };
  }

  if (acao === 'reset2') {
    const x = await alvo(); if (x.id === eu.id) throw new Erro(400, 'Use "Minha conta" para mudar a sua própria verificação.');
    await U.updateOne({ id: x.id }, { $set: { mfa: null, rec: [], confia: [] }, $unset: { totp: '', totpUlt: '' }, $inc: { sv: 1 } });
    await d.collection('sessoes').deleteMany({ uid: x.id });
    await registra('Redefiniu a verificação em duas etapas de ' + x.nome, eu.nome);
    await email(x.email, 'Verificação em duas etapas redefinida', 'O administrador redefiniu a verificação em duas etapas da sua conta. No próximo login, configure-a de novo.');
    return { usuarios: await lista() };
  }

  if (acao === 'politica') {
    const exige2fa = corpo.exige2fa !== false;
    await d.collection('config').updateOne({ _id: 'geral' }, { $set: { exige2fa } }, { upsert: true });
    await registra(`${exige2fa ? 'Ativou' : 'Desativou'} a exigência de duas etapas para administração e financeiro`, eu.nome);
    return { ok: true };
  }
  throw new Erro(400, 'Ação desconhecida.');
});
