// Segurança no servidor: senhas, sessões em cookie, TOTP, bloqueio por tentativas, regra de senha e e-mails.
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { db, Erro } from './db.js';

const pbkdf2 = promisify(crypto.pbkdf2);
export const CFG = {
  SESSAO: 8 * 36e5,          // sessão dura no máximo 8 h
  INATIVO: 20 * 60e3,        // e cai após 20 min sem uso
  COD_VALIDADE: 10 * 60e3,   // códigos por e-mail valem 10 min
  COD_TENT: 5,
  CONFIA: 30 * 864e5         // "confiar neste computador": 30 dias
};

/* ---------- utilidades ---------- */
export const agora = () => Date.now();
export const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
export const aleatorio = (n = 32) => crypto.randomBytes(n).toString('base64url');
export const uid = () => crypto.randomBytes(6).toString('hex');
export const cod6 = () => String(crypto.randomInt(0, 1e6)).padStart(6, '0');
export const iguais = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

// PBKDF2-SHA256, 150 mil iterações: o mesmo cálculo da versão anterior (no navegador), então os hashes antigos continuam válidos.
export async function hashSenha(senha, salt) { return (await pbkdf2(String(senha), String(salt), 150000, 32, 'sha256')).toString('hex'); }
export async function confereSenha(u, senha) { return !!u?.hash && iguais(await hashSenha(senha, u.salt), u.hash); }
export async function novaSenhaHash(senha) { const salt = crypto.randomBytes(16).toString('hex'); return { salt, hash: await hashSenha(senha, salt) }; }
export function senhaTemporaria() { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789#@$%&*'; return Array.from(crypto.randomBytes(16), x => a[x % a.length]).join(''); }

/* ---------- regra de senha (a mesma mostrada na tela) ---------- */
const COMUNS = ['12345678', '123456789', '1234567890', '87654321', '11111111', '00000000', 'password', 'senha123', 'senha1234', 'qwerty123', 'abc12345', 'clinica123', 'clingest', 'admin123', 'mudar123', 'brasil123', 'vitality'];
export function senhaFraca(pw, u = {}) {
  const p = String(pw || ''), l = p.toLowerCase();
  if (p.length < 10) return 'Use pelo menos 10 caracteres.';
  if (p.length > 200) return 'Senha longa demais.';
  if (!/[a-zA-Z]/.test(p) || !/\d/.test(p)) return 'Misture letras e números.';
  if (/^(.)\1+$/.test(p) || COMUNS.some(c => l.includes(c))) return 'Esta senha é muito comum. Escolha outra.';
  const partes = [...String(u.nome || '').toLowerCase().split(/\s+/), String(u.email || '').toLowerCase().split('@')[0]].filter(x => x.length >= 4);
  if (partes.some(x => l.includes(x))) return 'Não use seu nome ou seu e-mail na senha.';
  return '';
}

/* ---------- usuário como o navegador recebe (nunca hash, salt, segredo do TOTP ou códigos) ---------- */
export function precisa2(u, config) { return config?.exige2fa !== false && (u.admin || (u.perm || []).includes('fin')); }
export function publico(u, config) {
  return {
    id: u.id, nome: u.nome, email: u.email, cargo: u.cargo || '', admin: !!u.admin, perm: u.perm || [], prof: u.prof || '',
    ativo: u.ativo !== false, mfa: u.mfa || null, mustChange: !!u.mustChange, rec: (u.rec || []).length,
    confia: (u.confia || []).filter(c => c.exp > agora()).length, precisa2: precisa2(u, config)
  };
}
export async function config() { return (await (await db()).collection('config').findOne({ _id: 'geral' })) || {}; }

/* ---------- cookies ---------- */
export function lerCookies(req) {
  const o = {}; String(req.headers.cookie || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); });
  return o;
}
function seguro(req) { const h = String(req.headers.host || ''); return !/^(localhost|127\.0\.0\.1)(:|$)/.test(h); }
export function poeCookie(req, res, nome, valor, maxAgeSeg) {
  const c = `${nome}=${encodeURIComponent(valor)}; Path=/; HttpOnly; SameSite=Lax${seguro(req) ? '; Secure' : ''}; Max-Age=${maxAgeSeg}`;
  const atual = res.getHeader('Set-Cookie'); res.setHeader('Set-Cookie', [...(Array.isArray(atual) ? atual : atual ? [atual] : []), c]);
}

/* ---------- sessões (guardadas no MongoDB; o navegador só tem um token aleatório num cookie HttpOnly) ---------- */
export async function criaSessao(req, res, u) {
  const d = await db(), token = aleatorio(32), t = agora();
  await d.collection('sessoes').insertOne({ _id: sha(token), uid: u.id, sv: u.sv || 0, ini: t, ult: t, exp: new Date(t + CFG.SESSAO) });
  poeCookie(req, res, 'cg_s', token, CFG.SESSAO / 1000);
  return sha(token);
}
export async function encerraSessao(req, res) {
  const tk = lerCookies(req).cg_s; if (tk) await (await db()).collection('sessoes').deleteOne({ _id: sha(tk) });
  poeCookie(req, res, 'cg_s', '', 0);
}
// Confere o cookie; devolve { u, sid, cfg } ou lança 401.
export async function sessao(req, { opcional = false } = {}) {
  const d = await db(), tk = lerCookies(req).cg_s;
  const nega = m => { if (opcional) return null; throw new Erro(401, m || 'Sua sessão terminou. Entre novamente.', 'sem-sessao'); };
  if (!tk) return nega('Entre para continuar.');
  const s = await d.collection('sessoes').findOne({ _id: sha(tk) }), t = agora();
  if (!s) return nega();
  const u = await d.collection('usuarios').findOne({ id: s.uid });
  const motivo = !u || u.ativo === false ? 'Sua conta foi desativada.' : (u.sv || 0) !== s.sv ? 'Sua senha ou suas sessões foram alteradas. Entre novamente.'
    : t - s.ini > CFG.SESSAO ? 'Sua sessão expirou. Entre novamente.' : t - s.ult > CFG.INATIVO ? 'Você foi desconectado por inatividade.' : '';
  if (motivo) { await d.collection('sessoes').deleteOne({ _id: s._id }); return nega(motivo); }
  if (t - s.ult > 30e3) await d.collection('sessoes').updateOne({ _id: s._id }, { $set: { ult: t } });
  return { u, sid: s._id, cfg: await config() };
}
// Bloqueia o uso do sistema enquanto houver troca de senha ou duas etapas pendentes.
export function exigePronto(ctx) {
  if (ctx.u.mustChange) throw new Erro(403, 'Troque a senha temporária para continuar.', 'trocar-senha');
  if (precisa2(ctx.u, ctx.cfg) && !ctx.u.mfa) throw new Erro(403, 'Ative a verificação em duas etapas para continuar.', 'ativar-2fa');
}
export const pode = (u, setor) => !!u && (u.admin || (u.perm || []).includes(setor));

/* ---------- TOTP (aplicativo autenticador) ---------- */
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function b32(buf) { let bits = '', out = ''; for (const b of buf) bits += b.toString(2).padStart(8, '0'); for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)]; return out; }
function deb32(s) { let bits = ''; for (const c of String(s).replace(/=+$/, '').toUpperCase()) { const i = B32.indexOf(c); if (i >= 0) bits += i.toString(2).padStart(5, '0'); } const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out); }
export function hotp(segredo, contador) {
  const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(contador));
  const h = crypto.createHmac('sha1', deb32(segredo)).update(m).digest(), o = h[19] & 15;
  return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0');
}
// Aceita o código atual e o vizinho (±30 s) e recusa reutilizar um código já usado.
export function confereTotp(segredo, cod, ultimo = 0) {
  const c = Math.floor(agora() / 30e3);
  for (const d of [0, -1, 1]) if (c + d > ultimo && iguais(hotp(segredo, c + d), cod)) return c + d;
  return 0;
}
export function codigosRecuperacao(id) {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const c = Array.from({ length: 8 }, () => { const s = Array.from(crypto.randomBytes(8), x => a[x % a.length]).join(''); return s.slice(0, 4) + '-' + s.slice(4); });
  return { codigos: c, hashes: c.map(x => sha(x + id)) };
}

/* ---------- bloqueio progressivo por senha errada (vale para todos os computadores) ---------- */
export async function bloqueio(email) { const b = await (await db()).collection('bloqueios').findOne({ _id: email }); return Math.max(0, (b?.ate || 0) - agora()); }
export async function falhaLogin(email, quantas = 1) {
  const d = await db(), c = d.collection('bloqueios'), b = (await c.findOne({ _id: email })) || { _id: email, n: 0, ate: 0, b: 0 };
  b.n += quantas;
  if (b.n >= 5) {
    b.b++; b.n = 0; b.ate = agora() + Math.min(15 * 60e3, 30e3 * 2 ** (b.b - 1));
    await registra(`Acesso bloqueado temporariamente por senha errada: ${email}`, 'sistema');
    if (b.b >= 3) await d.collection('alertas').insertOne({ t: agora(), x: `A conta ${email} foi bloqueada ${b.b} vezes por senha errada.` });
  }
  b.exp = new Date(agora() + 864e5);
  await c.replaceOne({ _id: email }, b, { upsert: true });
  return b;
}
export async function liberaLogin(email) { await (await db()).collection('bloqueios').deleteOne({ _id: email }); }

/* ---------- limite simples de pedidos (formulário público do site) ---------- */
export async function limite(chave, max, janelaMs) {
  const r = await (await db()).collection('limites').findOneAndUpdate(
    { _id: chave }, { $inc: { n: 1 }, $setOnInsert: { exp: new Date(agora() + janelaMs) } }, { upsert: true, returnDocument: 'after' });
  if ((r?.n || r?.value?.n || 1) > max) throw new Erro(429, 'Muitas tentativas em pouco tempo. Tente de novo mais tarde.', 'limite');
}
export const ipDe = req => String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();

/* ---------- registro de segurança ---------- */
export async function registra(x, quem) { await (await db()).collection('seg').insertOne({ id: uid(), t: agora(), u: quem || '—', x: String(x).slice(0, 300) }); }
export async function registraAtividade(x, quem) { await (await db()).collection('log').insertOne({ id: uid(), t: agora(), u: quem || '—', x: String(x).slice(0, 300) }); }

/* ---------- e-mails ----------
   Com RESEND_API_KEY e EMAIL_REMETENTE configurados, o e-mail é enviado de verdade (resend.com).
   Sem eles, fica só na coleção "emails" e aparece na "Caixa de e-mails simulada" (quando CLINGEST_DEMO=1). */
export const modoDemo = () => process.env.CLINGEST_DEMO === '1';
export async function email(para, assunto, corpo) {
  const d = await db(), doc = { id: uid(), t: agora(), para, assunto, corpo, enviado: false, expira: new Date(agora() + 30 * 864e5) };
  if (process.env.RESEND_API_KEY && process.env.EMAIL_REMETENTE && /@/.test(para)) {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: process.env.EMAIL_REMETENTE, to: [para], subject: assunto, text: corpo })
      });
      doc.enviado = r.ok;
    } catch (e) { doc.enviado = false; }
  }
  // Fora do modo demonstração, o texto (que pode ter códigos) não fica guardado no banco.
  if (!modoDemo()) doc.corpo = doc.enviado ? '(enviado)' : '(não enviado: configure RESEND_API_KEY e EMAIL_REMETENTE)';
  await d.collection('emails').insertOne(doc);
  return doc.enviado;
}

/* ---------- primeiro administrador ----------
   Se não houver nenhum usuário, cria o administrador. Senha temporária: CLINGEST_ADMIN_SENHA (variável da Vercel);
   sem ela, vale a senha temporária entregue com o projeto (o hash abaixo é o mesmo de sistema/config.js). */
export async function garanteAdmin() {
  const c = (await db()).collection('usuarios');
  if (await c.countDocuments({}, { limit: 1 })) return;
  const email = (process.env.CLINGEST_ADMIN_EMAIL || 'admin@clingest.local').toLowerCase();
  const s = process.env.CLINGEST_ADMIN_SENHA ? await novaSenhaHash(process.env.CLINGEST_ADMIN_SENHA)
    : { salt: '270a78ac407e95e3b16d044e4d6e94b0', hash: '2f692015cc9761e6d1256bf3649dd3dd48c353e4d2325bb789dfcbd3fb5aa197' };
  try { await c.insertOne({ id: 'admin', nome: 'Administrador', email, cargo: 'Administrador', admin: true, perm: ['at', 'rh', 'fin'], ativo: true, mustChange: true, sv: 0, ...s }); } catch (e) { /* outra chamada criou ao mesmo tempo */ }
}
