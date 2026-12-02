/* ClinGest: segurança da conta e suporte.
   - Login em duas etapas (app autenticador TOTP ou código por e-mail), códigos de recuperação e "confiar neste computador".
   - Recuperação de senha com código de 6 dígitos (10 min, 5 tentativas, uso único).
   - Sessão com saída por inatividade, versão de sessão (trocar a senha encerra as outras sessões) e bloqueio progressivo.
   - Regra de senha forte, histórico de segurança, ajuda e suporte, lembretes de consulta.
   LIMITAÇÃO: sem servidor, os e-mails são SIMULADOS numa caixa de e-mails local (demonstração) e tudo fica no navegador.
   Com backend: troque SG.email() por um serviço de e-mail e mova as verificações para o servidor.
   Este arquivo é carregado ANTES de app.js; as funções usam os dados de app.js só quando são chamadas. */
const SG = {
  INATIVO: 20 * 60e3,          // sai após 20 min sem uso
  AVISO: 60e3,                 // avisa 1 min antes
  SESSAO: 8 * 36e5,            // duração máxima da sessão: 8 h
  COD_VALIDADE: 10 * 60e3,     // códigos por e-mail valem 10 min
  COD_TENT: 5,                 // tentativas por código
  CONFIA: 30 * 864e5,          // "confiar neste computador": 30 dias
  ult: Date.now(), timer: 0, avisando: false,
  suporte: () => window.CG_SUPORTE || {},
  ls: { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch (e) { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) {} } }
};

/* ---------- utilidades ---------- */
SG.sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
SG.cod6 = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, '0');
SG.dt = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
SG.mascara = em => { const [a, b] = String(em).split('@'); return b ? a.slice(0, 2) + '•••@' + b : a.slice(0, 2) + '•••' };
SG.disp = () => { let d = SG.ls.get('cg-disp'); if (!d) { d = uid() + uid(); SG.ls.set('cg-disp', d) } return d };
SG.log = (x, quem) => { T('seg').unshift({ t: Date.now(), u: quem || USER?.nome || '—', x }); DB.seg = DB.seg.slice(0, 300); save() };

/* ---------- e-mails simulados (demonstração) ---------- */
SG.email = (para, assunto, corpo) => { const a = SG.ls.get('clingest-emails', []); a.unshift({ id: uid(), t: Date.now(), para, assunto, corpo }); SG.ls.set('clingest-emails', a.slice(0, 60)) };
SG.caixa = (filtro = '') => {
  // Abre por cima da tela atual (não substitui o formulário de código), para a pessoa voltar e usar o código.
  document.querySelectorAll('.caixa-sim').forEach(x => x.remove());
  const a = SG.ls.get('clingest-emails', []).filter(m => !filtro || m.para === filtro);
  const d = document.createElement('div'); d.className = 'caixa-sim'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', 'Caixa de e-mails simulada');
  d.innerHTML = `<div><h2>Caixa de e-mails simulada</h2><p class="demo">Demonstração: num sistema com servidor, estas mensagens chegariam ao e-mail de cada pessoa.</p>
  <ul class="ls mails">${a.map((m, i) => { const c = (m.corpo.match(/\b\d{6}\b/) || [])[0]; return `<li${i === 0 ? ' class="nova"' : ''}><div><b>${E(m.assunto)}</b><small>Para ${E(m.para)} · ${SG.dt(m.t)}</small></div><p>${E(m.corpo).replace(/\n/g, '<br>')}</p>${c ? `<button type="button" class="bt p" data-s="usar-cod" data-c="${c}">Usar o código ${c}</button>` : ''}</li>` }).join('') || '<li><small>Nenhuma mensagem.</small></li>'}</ul>
  <div class="ma"><button type="button" class="bt s" data-s="fecha-caixa">Voltar</button></div></div>`;
  document.body.append(d); (d.querySelector('[data-s=usar-cod]') || d.querySelector('[data-s=fecha-caixa]')).focus();
};
SG.fechaCaixa = () => document.querySelectorAll('.caixa-sim').forEach(x => x.remove());
SG.usaCodigo = c => {
  SG.fechaCaixa();
  const campo = [...document.querySelectorAll('input[name=cod]')].find(x => x.offsetParent !== null);
  if (!campo) return toast('Abra a tela do código e tente de novo.', 1);
  campo.value = c; campo.dispatchEvent(new Event('input', { bubbles: true }));
  const prox = [...campo.form.querySelectorAll('input:not([type=hidden]):not([type=checkbox])')].find(x => !x.value) || campo.form.querySelector('button.bt:not(.s)');
  prox?.focus(); toast('Código preenchido.');
};
// Esc fecha só a caixa de e-mails, sem fechar o formulário que está embaixo dela
addEventListener('keydown', e => { if (e.key === 'Escape' && document.querySelector('.caixa-sim')) { e.stopImmediatePropagation(); SG.fechaCaixa() } }, true);

/* ---------- regra de senha ---------- */
SG.COMUNS = ['12345678', '123456789', '1234567890', '87654321', '11111111', '00000000', 'password', 'senha123', 'senha1234', 'qwerty123', 'abc12345', 'clinica123', 'clingest', 'admin123', 'mudar123', 'brasil123', 'vitality'];
SG.fraca = (pw, u = {}) => {
  const p = String(pw), l = p.toLowerCase();
  if (p.length < 10) return 'Use pelo menos 10 caracteres.';
  if (!/[a-zA-Z]/.test(p) || !/\d/.test(p)) return 'Misture letras e números.';
  if (/^(.)\1+$/.test(p) || SG.COMUNS.some(c => l.includes(c))) return 'Esta senha é muito comum. Escolha outra.';
  const partes = [...String(u.nome || '').toLowerCase().split(/\s+/), String(u.email || '').toLowerCase().split('@')[0]].filter(x => x.length >= 4);
  if (partes.some(x => l.includes(x))) return 'Não use seu nome ou seu e-mail na senha.';
  return '';
};
SG.forca = p => { let s = 0; if (p.length >= 10) s++; if (p.length >= 14) s++; if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++; if (/\d/.test(p) && /[^\w\s]/.test(p)) s++; return s };
SG.campoSenha = (nome, rotulo, ac = 'new-password') => `<label>${rotulo}<div class="pw"><input name="${nome}" type="password" autocomplete="${ac}" required data-forca="${nome === 'n' ? 1 : ''}"><button type="button" data-s="ver">Mostrar</button></div>${nome === 'n' ? '<div class="forca" aria-live="polite"><i></i><span>Mínimo de 10 caracteres, com letras e números.</span></div>' : ''}</label>`;
document.addEventListener('input', e => {
  if (!e.target.dataset.forca) return;
  const s = SG.forca(e.target.value), box = e.target.closest('label').querySelector('.forca');
  box.dataset.n = e.target.value ? s : ''; box.querySelector('span').textContent = e.target.value ? ['Muito fraca', 'Fraca', 'Razoável', 'Boa', 'Forte'][s] + (SG.fraca(e.target.value, USER || {}) ? ' · ' + SG.fraca(e.target.value, USER || {}) : '') : 'Mínimo de 10 caracteres, com letras e números.';
});

/* ---------- bloqueio progressivo por tentativas ---------- */
SG.bloq = {
  k: 'cg-bloqueios',
  get(em) { return SG.ls.get(this.k, {})[em] || { n: 0, ate: 0, b: 0 } },
  put(em, v) { const a = SG.ls.get(this.k, {}); if (v) a[em] = v; else delete a[em]; SG.ls.set(this.k, a) },
  resta(em) { return Math.max(0, this.get(em).ate - Date.now()) },
  falha(em) {
    const v = this.get(em); v.n++;
    if (v.n >= 5) {
      v.b++; v.n = 0; v.ate = Date.now() + Math.min(15 * 60e3, 30e3 * 2 ** (v.b - 1));
      SG.log(`Acesso bloqueado temporariamente por senha errada: ${em}`, 'sistema');
      if (v.b >= 3) { T('alertasSeg').unshift({ t: Date.now(), x: `A conta ${em} foi bloqueada ${v.b} vezes por senha errada.` }); DB.alertasSeg = DB.alertasSeg.slice(0, 20); save() }
    }
    this.put(em, v); return v;
  },
  ok(em) { this.put(em, null) }
};

/* ---------- sessão ---------- */
function sess() { try { return JSON.parse(sessionStorage.getItem('cg-s') || 'null') } catch (e) { return null } }
SG.gravaSessao = u => { const s = sess(), n = { id: u.id, v: u.sv || 0, ini: s?.id === u.id ? s.ini : Date.now(), ult: Date.now() }; try { sessionStorage.setItem('cg-s', JSON.stringify(n)) } catch (e) {} };
SG.sessaoValida = () => {
  const s = sess(); if (!s) return null;
  const u = T('usuarios').find(x => x.id === s.id && x.ativo !== false);
  if (!u || (u.sv || 0) !== s.v || Date.now() - s.ini > SG.SESSAO || Date.now() - s.ult > SG.INATIVO) { try { sessionStorage.removeItem('cg-s') } catch (e) {} return null }
  return u;
};
['pointerdown', 'keydown', 'scroll', 'touchstart', 'mousemove'].forEach(ev => addEventListener(ev, () => {
  if (!USER || SG.avisando) return; const n = Date.now(); if (n - SG.ult > 15e3) { SG.ult = n; SG.gravaSessao(USER) }
}, { passive: true, capture: true }));
SG.vigia = () => {
  clearInterval(SG.timer); SG.ult = Date.now();
  SG.timer = setInterval(() => {
    if (!USER) return clearInterval(SG.timer);
    const s = sess();
    if (!s || (by('usuarios', USER.id)?.sv || 0) !== s.v) { sair('Sua senha ou suas sessões foram alteradas. Entre novamente.'); return }
    if (Date.now() - s.ini > SG.SESSAO) { sair('Sua sessão expirou. Entre novamente.'); return }
    const parado = Date.now() - SG.ult;
    if (parado >= SG.INATIVO) { SG.log('Saiu por inatividade'); sair('Você foi desconectado por inatividade.'); return }
    if (parado >= SG.INATIVO - SG.AVISO && !SG.avisando) {
      SG.avisando = true;
      const m = document.createElement('div'); m.className = 'aviso-in'; m.setAttribute('role', 'alertdialog'); m.setAttribute('aria-live', 'assertive');
      m.innerHTML = `<div><h2>Você ainda está aí?</h2><p>Por segurança, você será desconectado em <b id="cg-cont">60</b> segundos.</p><div class="ma"><button class="bt s" data-s="sair-agora">Sair</button><button class="bt" data-s="continuar">Continuar conectado</button></div></div>`;
      document.body.append(m); m.querySelector('[data-s=continuar]').focus();
      const iv = setInterval(() => { const r = Math.max(0, Math.ceil((SG.INATIVO - (Date.now() - SG.ult)) / 1000)); const c = $('#cg-cont'); if (c) c.textContent = r; if (!document.body.contains(m)) clearInterval(iv) }, 500);
    }
  }, 5e3);
};
SG.fimAviso = () => { document.querySelectorAll('.aviso-in').forEach(x => x.remove()); SG.avisando = false; SG.ult = Date.now(); if (USER) SG.gravaSessao(USER) };
function refresh() {
  if (!USER) return true;
  const u = by('usuarios', USER.id);
  if (!u || u.ativo === false) { USER = null; sair('Sua conta foi desativada ou removida.'); return false }
  const s = sess(); if (!s || (u.sv || 0) !== s.v) { USER = null; sair('Sua senha ou suas sessões foram alteradas. Entre novamente.'); return false }
  USER = u; return true;
}
function sair(msg) {
  try { sessionStorage.removeItem('cg-s') } catch (e) {}
  clearInterval(SG.timer); USER = null; SG.fimAviso();
  $('#md').hidden = true; $('#app').hidden = true; $('#auth').hidden = false; telaLogin(); if (typeof msg === 'string') $('#er').textContent = msg;
}

/* ---------- TOTP (app autenticador: Google Authenticator, Microsoft Authenticator etc.) ---------- */
SG.B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
SG.b32 = bytes => { let bits = '', out = ''; bytes.forEach(b => bits += b.toString(2).padStart(8, '0')); for (let i = 0; i < bits.length; i += 5) out += SG.B32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)]; return out };
SG.deb32 = s => { let bits = ''; s.replace(/=+$/, '').toUpperCase().split('').forEach(c => bits += SG.B32.indexOf(c).toString(2).padStart(5, '0')); const b = []; for (let i = 0; i + 8 <= bits.length; i += 8) b.push(parseInt(bits.slice(i, i + 8), 2)); return new Uint8Array(b) };
SG.hotp = async (seg, cont) => {
  const k = await crypto.subtle.importKey('raw', SG.deb32(seg), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const m = new ArrayBuffer(8), dv = new DataView(m); dv.setUint32(0, Math.floor(cont / 2 ** 32)); dv.setUint32(4, cont >>> 0);
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', k, m)), o = h[19] & 15;
  return String((((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1e6).padStart(6, '0');
};
SG.confereTotp = async (u, cod) => {
  const c = Math.floor(Date.now() / 30e3);
  for (const d of [0, -1, 1]) if (c + d > (u.totpUlt || 0) && await SG.hotp(u.totp, c + d) === cod) { u.totpUlt = c + d; save(); return true }
  return false;
};
SG.qr = (txt, el) => {
  const desenha = () => { try { const q = qrcode(0, 'M'); q.addData(txt); q.make(); el.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }) } catch (e) { el.remove() } };
  if (window.qrcode) return desenha();
  const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js'; s.onload = desenha; s.onerror = () => el.remove(); document.head.append(s);
};
SG.codigosRec = async u => {
  const c = Array.from({ length: 8 }, () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = crypto.getRandomValues(new Uint32Array(8)); return [...r].map(x => a[x % a.length]).join('').replace(/(.{4})/, '$1-') });
  u.rec = await Promise.all(c.map(x => SG.sha(x + u.id))); save(); return c;
};
SG.precisa2 = u => DB.config?.exige2fa !== false && (u.admin || (u.perm || []).includes('fin'));

/* ---------- tela de login (etapa 1: e-mail e senha) ---------- */
function telaLogin() {
  const sp = SG.suporte(), lembrado = SG.ls.get('cg-lembrar', '');
  $('#fl').innerHTML = `<h2>${MED ? 'Acesso do médico' : 'Acesse sua conta'}</h2>${MED ? '<div class="nt">Use o e-mail e a senha criados pelo administrador. Você verá a sua agenda de consultas.</div>' : ''}
  <label>E-mail ou usuário<input name="email" autocomplete="username" required value="${E(lembrado)}"></label>
  <label>Senha<div class="pw"><input name="senha" type="password" autocomplete="current-password" required><button type="button" data-s="ver">Mostrar</button></div></label>
  <label class="ck"><input type="checkbox" name="lembrar"${lembrado ? ' checked' : ''}> Lembrar meu e-mail neste computador</label>
  <div class="er" id="er" role="alert"></div><button class="bt">Entrar</button>
  <div class="lks"><button type="button" class="lk" data-s="esqueci">Esqueci minha senha</button><button type="button" class="lk" data-s="ajuda">Precisa de ajuda?</button></div>
  <p class="sigilo">Acesso restrito à equipe autorizada. As ações ficam registradas, e os dados de pacientes são sigilosos (LGPD).</p>
  <a class="bt s" href="../" style="text-align:center">← Voltar à página inicial</a>
  ${sp.demonstrativo !== false ? '<button type="button" class="lk demo-lk" data-s="caixa">Caixa de e-mails simulada (demonstração)</button>' : ''}`;
  $('#fl').onsubmit = async e => {
    e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)), er = $('#er'); er.textContent = '';
    if (!crypto?.subtle) { er.textContent = 'Abra o sistema por https ou localhost para usar o login.'; return }
    const em = v.email.trim().toLowerCase(), r = SG.bloq.resta(em);
    if (r) { er.textContent = `Muitas tentativas. Tente de novo em ${Math.ceil(r / 1000)} segundos ou use "Esqueci minha senha".`; return }
    SG.ls.set('cg-lembrar', v.lembrar ? em : '');
    const u = T('usuarios').find(x => x.email === em);
    if (u && await hash(v.senha, u.salt) === u.hash) {
      if (u.ativo === false) { er.textContent = 'Conta desativada. Procure o administrador.'; return }
      if (MED && !u.prof) { er.textContent = 'Esta conta não está vinculada a um profissional. Procure o administrador.'; return }
      SG.bloq.ok(em);
      if (u.mfa && !(await SG.confiavel(u))) return SG.etapa2(u);
      return entrar(u);
    }
    const b = SG.bloq.falha(em); SG.log(`Tentativa de login com senha errada: ${em}`, 'sistema');
    er.textContent = b.ate > Date.now() ? `Muitas tentativas. Acesso bloqueado por ${Math.ceil((b.ate - Date.now()) / 1000)} segundos.` : 'E-mail/usuário ou senha incorretos.';
  };
}

/* ---------- etapa 2: código do app autenticador, código por e-mail ou código de recuperação ---------- */
SG.confiavel = async u => { const t = SG.ls.get('cg-confia-' + u.id); if (!t) return false; const h = await SG.sha(t); return (u.confia || []).some(c => c.h === h && c.exp > Date.now()) };
SG.enviaCodigoLogin = async u => {
  const c = SG.cod6(); u.mfaCod = { h: await SG.sha(c + u.id), exp: Date.now() + SG.COD_VALIDADE, tent: 0, env: Date.now() }; save();
  SG.email(u.email, 'Seu código de acesso ao ClinGest', `Use o código ${c} para entrar. Ele vale por 10 minutos.\nSe não foi você, troque sua senha e avise o suporte.`);
};
SG.etapa2 = async (u, modo) => {
  modo = modo || (u.mfa === 'email' ? 'email' : 'app');
  if (modo === 'email' && !(u.mfaCod?.exp > Date.now())) await SG.enviaCodigoLogin(u);
  const txt = { app: 'Digite o código de 6 dígitos que aparece no seu aplicativo autenticador.', email: `Enviamos um código de 6 dígitos para ${E(SG.mascara(u.email))}. Ele vale por 10 minutos.`, rec: 'Digite um dos códigos de recuperação que você guardou ao ativar a verificação. Cada código só funciona uma vez.' }[modo];
  $('#fl').innerHTML = `<h2>Verificação em duas etapas</h2><p class="sub2">${txt}</p>
  <label>${modo === 'rec' ? 'Código de recuperação' : 'Código'}<input name="cod" ${modo === 'rec' ? 'placeholder="XXXX-XXXX" autocomplete="off"' : 'inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" placeholder="000000"'} required class="cod"></label>
  <label class="ck"><input type="checkbox" name="confia"> Confiar neste computador por 30 dias</label>
  <div class="er" id="er" role="alert"></div><button class="bt">Verificar</button>
  <div class="lks">${modo !== 'rec' ? '<button type="button" class="lk" data-s="m-rec">Usar código de recuperação</button>' : `<button type="button" class="lk" data-s="m-${u.mfa === 'email' ? 'email' : 'app'}">Voltar ao código</button>`}
  ${modo === 'email' ? '<button type="button" class="lk" data-s="reenviar">Reenviar código</button>' : ''}<button type="button" class="lk" data-s="ajuda">Perdi o acesso</button></div>
  ${modo === 'email' && SG.suporte().demonstrativo !== false ? '<button type="button" class="lk demo-lk" data-s="caixa">Ver o código na caixa de e-mails simulada</button>' : ''}
  <button type="button" class="bt s" data-s="cancelar">Cancelar</button>`;
  SG.u2 = u; $('[name=cod]').focus();
  let tent = 0;
  $('#fl').onsubmit = async e => {
    e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)), er = $('#er'), cod = v.cod.trim().toUpperCase(); let ok = false;
    if (modo === 'app') ok = /^\d{6}$/.test(cod) && await SG.confereTotp(u, cod);
    else if (modo === 'email') { const m = u.mfaCod; if (!m || m.exp < Date.now()) { er.textContent = 'Código expirado. Clique em "Reenviar código".'; return } ok = await SG.sha(cod + u.id) === m.h; if (!ok && ++m.tent >= SG.COD_TENT) { delete u.mfaCod; save(); er.textContent = 'Código bloqueado após 5 tentativas. Clique em "Reenviar código".'; return } if (ok) { delete u.mfaCod; save() } }
    else { const h = await SG.sha((cod.includes('-') ? cod : cod.replace(/(.{4})/, '$1-')) + u.id), i = (u.rec || []).indexOf(h); ok = i >= 0; if (ok) { u.rec.splice(i, 1); save(); SG.log('Usou um código de recuperação', u.nome); SG.email(u.email, 'Código de recuperação usado', `Um código de recuperação foi usado para entrar na sua conta. Restam ${u.rec.length}.`) } }
    if (!ok) { SG.log('Código de verificação errado: ' + u.email, 'sistema'); if (++tent >= 5) { const bq = SG.bloq.get(u.email); bq.n = 4; SG.bloq.put(u.email, bq); SG.bloq.falha(u.email); sair('Muitas tentativas de código. Entre novamente mais tarde.'); return } er.textContent = 'Código incorreto. Confira e tente de novo.'; return }
    if (v.confia) { const t = uid() + uid() + uid(); SG.ls.set('cg-confia-' + u.id, t); u.confia = [...(u.confia || []).filter(c => c.exp > Date.now()), { h: await SG.sha(t), exp: Date.now() + SG.CONFIA }]; save(); SG.log('Marcou um computador como confiável', u.nome) }
    entrar(u);
  };
};

/* ---------- entrada no sistema ---------- */
async function entrar(u) {
  USER = u; SG.gravaSessao(u);
  const d = await SG.sha(SG.disp() + u.id), novo = !(u.disps || []).includes(d);
  if (novo) { u.disps = [...(u.disps || []), d].slice(-10); if ((u.disps || []).length > 1) SG.email(u.email, 'Novo acesso à sua conta', `Sua conta entrou no ClinGest em um computador ou navegador novo em ${SG.dt(Date.now())}.\nSe não foi você, troque sua senha e avise o suporte.`) }
  log('Entrou no sistema'); SG.log(novo ? 'Entrou no sistema (computador novo)' : 'Entrou no sistema'); save();
  $('#auth').hidden = true; $('#app').hidden = false; SG.vigia();
  go(location.hash.slice(1) || ((MED || u.prof && !u.admin && !(u.perm || []).length) && u.prof ? 'med' : 'ini'));
  SG.pendencias();
}
SG.pendencias = () => { if (!USER) return; if (USER.mustChange) trocaSenha(true); else if (SG.precisa2(USER) && !USER.mfa) SG.config2(true) };

/* ---------- troca de senha (pede a senha atual, exceto na troca obrigatória da senha temporária) ---------- */
function trocaSenha(ob) {
  modal(`<h2>${ob ? 'Defina uma nova senha' : 'Alterar senha'}</h2>${ob ? '<p style="color:var(--mu)">Por segurança, troque a senha temporária antes de continuar.</p>' : ''}
  ${ob ? '' : SG.campoSenha('a', 'Senha atual', 'current-password')}${SG.campoSenha('n', 'Nova senha')}${SG.campoSenha('c', 'Repita a nova senha')}`, async v => {
    const u = by('usuarios', USER.id);
    if (!ob && await hash(v.a, u.salt) !== u.hash) { SG.log('Tentou trocar a senha com a senha atual errada'); return toast('A senha atual está incorreta.', 1) }
    const f = SG.fraca(v.n, u); if (f) return toast(f, 1); if (v.n !== v.c) return toast('As senhas não conferem.', 1);
    if (await hash(v.n, u.salt) === u.hash) return toast('A nova senha precisa ser diferente da atual.', 1);
    u.salt = uid() + uid(); u.hash = await hash(v.n, u.salt); u.mustChange = false; u.sv = (u.sv || 0) + 1; USER = u; SG.gravaSessao(u);
    log('Alterou a própria senha'); SG.log('Alterou a própria senha (outras sessões encerradas)'); save();
    SG.email(u.email, 'Sua senha foi alterada', `A senha da sua conta no ClinGest foi alterada em ${SG.dt(Date.now())}.\nSe não foi você, fale com o suporte imediatamente.`);
    $('#md').hidden = true; toast('Senha alterada. Outras sessões abertas foram encerradas.'); draw(); SG.pendencias();
  });
  if (ob) $('#md [data-x=fm]').remove();
}

/* ---------- recuperação de senha ---------- */
SG.esqueci = () => {
  modal(`<h2>Recuperar acesso</h2><p style="color:var(--mu)">Informe o e-mail da sua conta. Se ele estiver cadastrado, enviaremos um código de 6 dígitos válido por 10 minutos.</p>
  <label>E-mail ou usuário<input name="email" autocomplete="username" required value="${E($('[name=email]')?.value || '')}"></label>
  <p class="nt2">Não tem acesso ao e-mail? Peça ao administrador da clínica uma senha temporária.</p>`, async v => {
    const em = v.email.trim().toLowerCase(), u = T('usuarios').find(x => x.email === em && x.ativo !== false);
    if (u) { const c = SG.cod6(); u.rst = { h: await SG.sha(c + u.id), exp: Date.now() + SG.COD_VALIDADE, tent: 0 }; save(); SG.email(u.email, 'Código para redefinir sua senha', `Seu código é ${c}. Ele vale por 10 minutos e só pode ser usado uma vez.\nSe não foi você que pediu, ignore esta mensagem: sua senha continua a mesma.`); SG.log('Pediu código de redefinição de senha', u.nome) }
    SG.redefinir(em);
  }, 'Enviar código');
};
SG.redefinir = em => {
  modal(`<h2>Digite o código</h2><p style="color:var(--mu)">Se <b>${E(em)}</b> estiver cadastrado, o código foi enviado. Confira também a caixa de spam.</p>
  <label>Código de 6 dígitos<input name="cod" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required class="cod" placeholder="000000"></label>
  ${SG.campoSenha('n', 'Nova senha')}${SG.campoSenha('c', 'Repita a nova senha')}
  ${SG.suporte().demonstrativo !== false ? `<button type="button" class="lk demo-lk" data-s="caixa" data-para="${E(em)}">Ver o código na caixa de e-mails simulada</button>` : ''}
  <button type="button" class="lk" data-s="esqueci">Pedir outro código</button>`, async v => {
    const u = T('usuarios').find(x => x.email === em && x.ativo !== false), r = u?.rst;
    if (!r || r.exp < Date.now()) return toast('Código inválido ou expirado. Peça outro código.', 1);
    if (await SG.sha(v.cod.trim() + u.id) !== r.h) { if (++r.tent >= SG.COD_TENT) { delete u.rst; toast('Código bloqueado após 5 tentativas. Peça outro código.', 1) } else toast('Código incorreto.', 1); save(); return }
    const f = SG.fraca(v.n, u); if (f) return toast(f, 1); if (v.n !== v.c) return toast('As senhas não conferem.', 1);
    u.salt = uid() + uid(); u.hash = await hash(v.n, u.salt); u.mustChange = false; u.sv = (u.sv || 0) + 1; delete u.rst; SG.bloq.ok(em); save();
    SG.log('Redefiniu a senha com código por e-mail (sessões encerradas)', u.nome);
    SG.email(u.email, 'Sua senha foi alterada', `A senha da sua conta foi redefinida em ${SG.dt(Date.now())}.\nSe não foi você, fale com o suporte imediatamente.`);
    $('#md').hidden = true; telaLogin(); $('[name=email]').value = em; $('#er').textContent = ''; toast('Senha redefinida. Entre com a nova senha.');
  }, 'Redefinir senha');
};

/* ---------- configurar verificação em duas etapas ---------- */
SG.config2 = obrig => {
  const u = by('usuarios', USER.id);
  modal(`<h2>Ative a verificação em duas etapas</h2><p style="color:var(--mu)">${obrig ? 'Contas com acesso ao financeiro ou à administração precisam de uma segunda etapa no login. ' : ''}Escolha como quer receber o código:</p>
  <div class="esc"><button type="button" class="opc" data-s="cfg-app"><b>Aplicativo autenticador</b><small>Google Authenticator, Microsoft Authenticator ou similar. Recomendado: funciona sem internet.</small></button>
  <button type="button" class="opc" data-s="cfg-email"><b>Código por e-mail</b><small>Enviado para ${E(SG.mascara(u.email))} a cada login.</small></button></div>`, null);
  if (obrig) $('#md [data-x=fm]').remove();
  SG.obrig2 = obrig;
};
SG.cfgApp = () => {
  const u = by('usuarios', USER.id), seg = SG.b32(crypto.getRandomValues(new Uint8Array(20))), uri = `otpauth://totp/ClinGest:${encodeURIComponent(u.email)}?secret=${seg}&issuer=ClinGest&digits=6&period=30`;
  modal(`<h2>Configurar o aplicativo</h2><ol class="passos2"><li>Abra o aplicativo autenticador e escolha adicionar conta.</li><li>Escaneie o QR code ou digite a chave abaixo.</li><li>Digite o código de 6 dígitos que aparecer.</li></ol>
  <div class="qr" id="qr"></div><p class="chave">Chave: <b>${seg.match(/.{1,4}/g).join(' ')}</b></p>
  <label>Código do aplicativo<input name="cod" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required class="cod" placeholder="000000"></label>`, async v => {
    if (!/^\d{6}$/.test(v.cod.trim())) return toast('Digite os 6 dígitos do aplicativo.', 1);
    const tmp = { totp: seg }; if (!(await SG.confereTotp(tmp, v.cod.trim()))) return toast('Código incorreto. Confira se o relógio do celular está certo e tente de novo.', 1);
    Object.assign(u, { mfa: 'totp', totp: seg, totpUlt: tmp.totpUlt }); SG.fim2(u, 'aplicativo autenticador');
  }, 'Ativar');
  if (SG.obrig2) $('#md [data-x=fm]').remove();
  SG.qr(uri, $('#qr'));
};
SG.cfgEmail = async () => {
  const u = by('usuarios', USER.id); await SG.enviaCodigoLogin(u);
  modal(`<h2>Confirmar o e-mail</h2><p style="color:var(--mu)">Enviamos um código para ${E(SG.mascara(u.email))}. Digite-o para ativar.</p>
  <label>Código<input name="cod" inputmode="numeric" maxlength="6" required class="cod" placeholder="000000" autocomplete="one-time-code"></label>
  ${SG.suporte().demonstrativo !== false ? `<button type="button" class="lk demo-lk" data-s="caixa" data-para="${E(u.email)}">Ver o código na caixa de e-mails simulada</button>` : ''}`, async v => {
    const m = u.mfaCod; if (!m || m.exp < Date.now()) return toast('Código expirado. Feche e tente de novo.', 1);
    if (await SG.sha(v.cod.trim() + u.id) !== m.h) { if (++m.tent >= SG.COD_TENT) delete u.mfaCod; save(); return toast('Código incorreto.', 1) }
    delete u.mfaCod; u.mfa = 'email'; SG.fim2(u, 'código por e-mail');
  }, 'Ativar');
  if (SG.obrig2) $('#md [data-x=fm]').remove();
};
SG.fim2 = async (u, como) => {
  const c = await SG.codigosRec(u); log('Ativou a verificação em duas etapas'); SG.log(`Ativou a verificação em duas etapas (${como})`);
  SG.email(u.email, 'Verificação em duas etapas ativada', `A verificação em duas etapas foi ativada na sua conta (${como}).`);
  SG.mostraRec(c);
};
SG.mostraRec = c => {
  SG.obrig2 = false;
  modal(`<h2>Guarde seus códigos de recuperação</h2><p style="color:var(--mu)">Use um destes códigos se perder o celular ou não receber o e-mail. Cada um funciona uma vez. Eles não serão mostrados de novo.</p>
  <ul class="recs">${c.map(x => `<li>${x}</li>`).join('')}</ul><button type="button" class="bt s" data-s="copiar-rec" data-v="${c.join(' ')}">Copiar códigos</button>`, () => { $('#md').hidden = true; draw() }, 'Já guardei');
  $('#md [data-x=fm]').remove();
};

/* ---------- minha conta e segurança ---------- */
SG.conta = () => {
  const u = by('usuarios', USER.id), ev = T('seg').filter(x => x.u === u.nome).slice(0, 6), conf = (u.confia || []).filter(c => c.exp > Date.now()).length;
  modal(`<h2>Minha conta e segurança</h2><ul class="ls conta">
  <li><div><b>Senha</b><small>Use pelo menos 10 caracteres, com letras e números.</small></div><button type="button" class="bt s p" data-s="senha">Alterar senha</button></li>
  <li><div><b>Verificação em duas etapas</b><small>${u.mfa ? `Ativa: ${u.mfa === 'totp' ? 'aplicativo autenticador' : 'código por e-mail'} · ${(u.rec || []).length} códigos de recuperação restantes` : 'Desativada'}${SG.precisa2(u) ? ' · obrigatória para sua conta' : ''}</small></div>
   <span class="acs">${u.mfa ? `<button type="button" class="bt s p" data-s="novos-rec">Novos códigos</button>${SG.precisa2(u) ? '' : '<button type="button" class="bt s p" data-s="desliga2">Desativar</button>'}<button type="button" class="bt s p" data-s="troca2">Trocar método</button>` : '<button type="button" class="bt p" data-s="cfg2">Ativar</button>'}</span></li>
  <li><div><b>Computadores confiáveis</b><small>${conf} computador(es) dispensado(s) da segunda etapa por 30 dias.</small></div>${conf ? '<button type="button" class="bt s p" data-s="esquecer-conf">Remover todos</button>' : ''}</li>
  <li><div><b>Sessões</b><small>Encerra o acesso em todos os outros computadores e navegadores.</small></div><button type="button" class="bt s p" data-s="encerrar">Encerrar outras sessões</button></li></ul>
  <h3 style="margin:16px 0 8px">Atividade recente da sua conta</h3><ul class="ls">${ev.map(x => `<li><span>${E(x.x)}</span><small>${SG.dt(x.t)}</small></li>`).join('') || '<li><small>Sem registros.</small></li>'}</ul>`, null);
};
SG.pedeSenha = (titulo, fn) => modal(`<h2>${titulo}</h2><p style="color:var(--mu)">Confirme sua senha atual para continuar.</p>${SG.campoSenha('a', 'Senha atual', 'current-password')}`, async v => {
  const u = by('usuarios', USER.id); if (await hash(v.a, u.salt) !== u.hash) return toast('Senha incorreta.', 1); fn(u);
}, 'Confirmar');

/* ---------- ajuda e suporte ---------- */
SG.ajuda = () => {
  const s = SG.suporte(), adm = (typeof DB !== 'undefined' ? T('usuarios').find(u => u.admin) : null), wa = String(s.whatsapp || '').replace(/\D/g, '');
  modal(`<h2>Ajuda e suporte</h2><ul class="ls conta">
  <li><div><b>Esqueci minha senha</b><small>Use "Esqueci minha senha" na tela de login: você recebe um código por e-mail. Também pode pedir uma senha temporária ao administrador${adm ? ` (${E(adm.nome)})` : ''}.</small></div></li>
  <li><div><b>Perdi o celular ou não recebo o código</b><small>Entre com um dos códigos de recuperação que você guardou. Sem eles, o administrador pode redefinir a sua verificação em duas etapas.</small></div></li>
  <li><div><b>Minha conta foi bloqueada</b><small>Após 5 senhas erradas o acesso fica bloqueado por alguns minutos, e o tempo aumenta a cada novo bloqueio. Aguarde ou redefina a senha.</small></div></li>
  <li><div><b>Fui desconectado sozinho</b><small>Por segurança, o sistema sai após 20 minutos sem uso e depois de 8 horas de sessão.</small></div></li></ul>
  <div class="suporte"><h3>${E(s.nome || 'Suporte técnico')}</h3>
  <p>Telefone: <b>${E(s.telefone || '—')}</b>${wa ? ` · <a href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}<br>E-mail: <b>${E(s.email || '—')}</b><br>${E(s.horario || '')}</p>
  ${s.demonstrativo !== false ? '<p class="demo">Contatos de suporte demonstrativos (projeto de TCC).</p>' : ''}</div>`, null);
};

/* ---------- ações dos botões desta parte ---------- */
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-s]'); if (!b) return; const a = b.dataset.s;
  if (a === 'ver') { const i = b.parentElement.querySelector('input'); i.type = i.type === 'password' ? 'text' : 'password'; b.textContent = i.type === 'password' ? 'Mostrar' : 'Ocultar' }
  else if (a === 'esqueci') SG.esqueci();
  else if (a === 'ajuda') SG.ajuda();
  else if (a === 'caixa') SG.caixa(b.dataset.para || '');
  else if (a === 'fecha-caixa') SG.fechaCaixa();
  else if (a === 'usar-cod') SG.usaCodigo(b.dataset.c);
  else if (a === 'cancelar') telaLogin();
  else if (a === 'm-rec') SG.etapa2(SG.u2, 'rec'); else if (a === 'm-app') SG.etapa2(SG.u2, 'app'); else if (a === 'm-email') SG.etapa2(SG.u2, 'email');
  else if (a === 'reenviar') { if (Date.now() - (SG.u2.mfaCod?.env || 0) < 60e3) return toast('Aguarde 1 minuto para pedir outro código.', 1); await SG.enviaCodigoLogin(SG.u2); toast('Enviamos um novo código.') }
  else if (a === 'continuar') SG.fimAviso();
  else if (a === 'sair-agora') { SG.log('Saiu do sistema'); sair() }
  else if (!USER) return;
  else if (a === 'conta') SG.conta();
  else if (a === 'senha') trocaSenha(false);
  else if (a === 'cfg2' || a === 'troca2') a === 'troca2' ? SG.pedeSenha('Trocar método', () => SG.config2(false)) : SG.config2(false);
  else if (a === 'cfg-app') SG.cfgApp(); else if (a === 'cfg-email') SG.cfgEmail();
  else if (a === 'novos-rec') SG.pedeSenha('Gerar novos códigos', async u => { SG.log('Gerou novos códigos de recuperação'); SG.mostraRec(await SG.codigosRec(u)) });
  else if (a === 'desliga2') SG.pedeSenha('Desativar a verificação em duas etapas', u => { Object.assign(u, { mfa: null, totp: null, rec: [], confia: [] }); SG.log('Desativou a verificação em duas etapas'); SG.email(u.email, 'Verificação em duas etapas desativada', 'A verificação em duas etapas da sua conta foi desativada. Se não foi você, fale com o suporte.'); save(); $('#md').hidden = true; toast('Verificação em duas etapas desativada.') });
  else if (a === 'esquecer-conf') { const u = by('usuarios', USER.id); u.confia = []; save(); SG.log('Removeu os computadores confiáveis'); SG.conta(); toast('Computadores confiáveis removidos.') }
  else if (a === 'encerrar') { const u = by('usuarios', USER.id); u.sv = (u.sv || 0) + 1; save(); SG.gravaSessao(u); SG.log('Encerrou as outras sessões'); toast('As outras sessões foram encerradas.') }
  else if (a === 'copiar-rec') { try { await navigator.clipboard.writeText(b.dataset.v); toast('Códigos copiados.') } catch (err) { toast('Selecione e copie os códigos manualmente.', 1) } }
  else if (a === 'ajuda-app') SG.ajuda();
  else if (a === 'reset2' && USER.admin) { const u = by('usuarios', b.dataset.id); if (!u) return; Object.assign(u, { mfa: null, totp: null, rec: [], confia: [], sv: (u.sv || 0) + 1 }); save(); SG.log('Redefiniu a verificação em duas etapas de ' + u.nome); SG.email(u.email, 'Verificação em duas etapas redefinida', 'O administrador redefiniu a verificação em duas etapas da sua conta. No próximo login, configure-a de novo.'); toast('Verificação em duas etapas redefinida.'); draw() }
  else if (a === 'exige2' && USER.admin) { DB.config = { ...DB.config, exige2fa: b.checked }; SG.log(`${b.checked ? 'Ativou' : 'Desativou'} a exigência de duas etapas para administração e financeiro`); save() }
  else if (a === 'lembrete') { const c = by('consultas', b.dataset.id); if (c) { c.lembrete = Date.now(); if (b.dataset.mail) SG.email(b.dataset.mail, 'Lembrete de consulta', b.dataset.txt); log('Enviou lembrete de consulta'); save(); setTimeout(draw, 300) } }
  else if (a === 'exporta') SG.exporta(b.dataset.id);
  else if (a === 'anonimiza' && USER.admin) SG.anonimiza(b.dataset.id);
});

/* ---------- LGPD: exportar e anonimizar dados de um paciente ---------- */
SG.exporta = id => {
  const c = by('clientes', id); if (!c) return;
  const dados = { paciente: c, consultas: T('consultas').filter(x => x.cliente === id).map(x => ({ data: x.data, hora: x.hora, tipo: x.tipo, status: x.status, profissional: nm('funcionarios', x.prof) })), exportadoEm: new Date().toISOString() };
  const txt = JSON.stringify(dados, null, 2);
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = `paciente-${c.nome.replace(/\W+/g, '-').toLowerCase()}.json`; document.body.append(a); a.click(); a.remove() } catch (e) {}
  SG.log('Exportou os dados do paciente ' + c.nome);
  modal(`<h2>Dados exportados</h2><p style="color:var(--mu)">O arquivo foi baixado. Se o download não começar, copie o conteúdo abaixo.</p><textarea rows="10" readonly>${E(txt)}</textarea>`, null);
};
SG.anonimiza = id => {
  const c = by('clientes', id); if (!c) return;
  modal(`<h2>Anonimizar paciente?</h2><p>Nome, telefone, e-mail e observações de <b>${E(c.nome)}</b> serão apagados. As consultas continuam no sistema, sem identificação, para o controle financeiro. <b>Esta ação não pode ser desfeita.</b></p>`, () => {
    const nome = c.nome; Object.assign(c, { nome: 'Paciente anonimizado ' + c.id.slice(0, 4).toUpperCase(), telefone: '', email: '', obs: '', consent: '', consentData: '', anon: new Date().toISOString().slice(0, 10) });
    SG.log('Anonimizou os dados do paciente ' + nome); log('Anonimizou um paciente'); save(); $('#md').hidden = true; toast('Dados do paciente anonimizados.'); draw();
  }, 'Anonimizar');
};

/* ---------- lembretes de consulta (WhatsApp funciona de verdade; e-mail é simulado) ---------- */
SG.lembretes = () => {
  const am = addD(hoje(), 1), l = T('consultas').filter(c => c.data === am && c.status !== 'Cancelada').sort((a, b) => a.hora.localeCompare(b.hora)), cl = (window.CG_SUPORTE || {}).clinica || 'a clínica';
  return `<div class="cd"><h2>Lembretes de amanhã</h2><ul class="ls">${l.map(c => {
    const p = by('clientes', c.cliente) || {}, tel = String(p.telefone || '').replace(/\D/g, ''), txt = `Olá, ${(p.nome || '').split(' ')[0]}! Lembrete da sua consulta em ${cl} amanhã (${fD(c.data)}) às ${c.hora}. Para confirmar, responda SIM. Para remarcar, responda REMARCAR.`;
    return `<li><span>${c.hora} · ${E(p.nome || '(removido)')}<br><small>${E(nm('funcionarios', c.prof))}</small></span><span class="acs">${c.lembrete ? '<span class="bg ok">Enviado</span>' : ''}${tel ? `<a class="bt s p" data-s="lembrete" data-id="${c.id}" data-txt="${E(txt)}" href="https://wa.me/${tel.length <= 11 ? '55' + tel : tel}?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}${p.email ? `<button class="bt s p" data-s="lembrete" data-id="${c.id}" data-mail="${E(p.email)}" data-txt="${E(txt)}">E-mail</button>` : ''}${!tel && !p.email ? '<small>Sem contato</small>' : ''}</span></li>`;
  }).join('') || '<li><small>Nenhuma consulta amanhã.</small></li>'}</ul></div>`;
};

/* ---------- registro de segurança (aba Usuários) ---------- */
SG.painelAdm = () => {
  const ev = T('seg').slice(0, 60);
  return `<div class="cd" style="margin-top:18px"><h2>Política de acesso</h2><label class="ck"><input type="checkbox" data-s="exige2"${DB.config?.exige2fa !== false ? ' checked' : ''}> Exigir verificação em duas etapas para administração e financeiro</label>
  <p style="color:var(--mu);font-size:.85rem;margin-top:8px">Regras fixas: senha com 10+ caracteres, letras e números; bloqueio progressivo após 5 senhas erradas; saída após 20 min sem uso; sessão de até 8 h.</p></div>
  <div class="cd" style="margin-top:18px"><h2>Registro de segurança</h2><div class="tw"><table><thead><tr><th>Quando</th><th>Quem</th><th>Evento</th></tr></thead><tbody>${ev.map(x => `<tr><td>${SG.dt(x.t)}</td><td>${E(x.u)}</td><td>${E(x.x)}</td></tr>`).join('') || '<tr><td class="vz" colspan="3">Sem eventos.</td></tr>'}</tbody></table></div></div>`;
};
