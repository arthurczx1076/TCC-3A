/* ClinGest: login, segurança da conta e suporte (front-end).
   Toda a verificação acontece no SERVIDOR (pasta api/ + MongoDB): senha, duas etapas, bloqueio, sessão e permissões.
   Este arquivo só mostra as telas e chama a API. Carregado depois de api.js e antes de app.js. */
const SG = {
  INATIVO: 20 * 60e3, AVISO: 60e3, PING: 2 * 60e3,
  ult: Date.now(), ultPing: Date.now(), timer: 0, avisando: false, demo: false, pend: null,
  suporte: () => window.CG_SUPORTE || {}
};

/* ---------- utilidades ---------- */
SG.dt = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
SG.log = x => { T('seg').unshift({ id: uid(), t: Date.now(), u: USER?.nome || '—', x }); save() };   // eventos do próprio uso (ex.: abriu uma ficha)
SG.erro = e => toast(e?.message || 'Não foi possível concluir. Tente de novo.', 1);

/* ---------- regra de senha (dica na tela; o servidor confere de novo) ---------- */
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
  const v = e.target.value, s = SG.forca(v), box = e.target.closest('label').querySelector('.forca'), f = SG.fraca(v, USER || {});
  box.dataset.n = v ? s : ''; box.querySelector('span').textContent = v ? ['Muito fraca', 'Fraca', 'Razoável', 'Boa', 'Forte'][s] + (f ? ' · ' + f : '') : 'Mínimo de 10 caracteres, com letras e números.';
});
// Abre um modal e devolve uma Promise resolvida quando o fluxo terminar.
SG.espera = abre => new Promise(ok => { SG.pend = ok; abre() });
SG.conclui = v => { const f = SG.pend; SG.pend = null; f?.(v) };

/* ---------- sessão: o servidor desconecta após 20 min sem uso; aqui só avisamos e mantemos viva enquanto há uso ---------- */
function refresh() { return !!USER }
['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(ev => addEventListener(ev, () => { if (USER && !SG.avisando) SG.ult = Date.now() }, { passive: true, capture: true }));
SG.vigia = () => {
  clearInterval(SG.timer); SG.ult = SG.ultPing = Date.now();
  SG.timer = setInterval(async () => {
    if (!USER) return clearInterval(SG.timer);
    const parado = Date.now() - SG.ult;
    if (parado >= SG.INATIVO) return sair('Você foi desconectado por inatividade.', 'inatividade');
    if (parado >= SG.INATIVO - SG.AVISO && !SG.avisando) {
      SG.avisando = true;
      const m = document.createElement('div'); m.className = 'aviso-in'; m.setAttribute('role', 'alertdialog');
      m.innerHTML = `<div><h2>Você ainda está aí?</h2><p>Por segurança, você será desconectado em <b id="cg-cont">60</b> segundos.</p><div class="ma"><button class="bt s" data-s="sair-agora">Sair</button><button class="bt" data-s="continuar">Continuar conectado</button></div></div>`;
      document.body.append(m); m.querySelector('[data-s=continuar]').focus();
      const iv = setInterval(() => { const c = $('#cg-cont'); if (c) c.textContent = Math.max(0, Math.ceil((SG.INATIVO - (Date.now() - SG.ult)) / 1000)); if (!document.body.contains(m)) clearInterval(iv) }, 500);
    }
    // Houve uso desde o último contato: avisa o servidor para a sessão não expirar.
    if (SG.ult > SG.ultPing && Date.now() - SG.ultPing > SG.PING) {
      SG.ultPing = Date.now();
      try { const r = await API('auth?acao=sessao'); if (!r.usuario) sair('Sua sessão terminou. Entre novamente.') } catch (e) {}
    }
  }, 5e3);
};
SG.fimAviso = async () => {
  document.querySelectorAll('.aviso-in').forEach(x => x.remove()); SG.avisando = false; SG.ult = Date.now();
  if (USER) { SG.ultPing = Date.now(); try { const r = await API('auth?acao=sessao'); if (!r.usuario) sair('Sua sessão terminou. Entre novamente.') } catch (e) {} }
};
function sair(msg, motivo) {
  const estava = !!USER;
  clearInterval(SG.timer); USER = null; DB = {}; SG.pend = null;
  document.querySelectorAll('.aviso-in').forEach(x => x.remove()); SG.avisando = false;
  if (estava) API('auth', { acao: 'sair', motivo }).catch(() => {});
  $('#md').hidden = true; $('#app').hidden = true; $('#app').innerHTML = ''; $('#auth').hidden = false; telaLogin();
  if (typeof msg === 'string') $('#er').textContent = msg;
}

/* ---------- tela de login (etapa 1: e-mail e senha) ---------- */
function telaLogin() {
  const lembrado = localStorage.getItem('cg-lembrar') || '';
  $('#fl').innerHTML = `<h2>${MED ? 'Acesso do médico' : 'Acesse sua conta'}</h2>${MED ? '<div class="nt">Use o e-mail e a senha criados pelo administrador. Você verá a sua agenda de consultas.</div>' : ''}
  <label>E-mail ou usuário<input name="email" autocomplete="username" required value="${E(lembrado)}"></label>
  <label>Senha<div class="pw"><input name="senha" type="password" autocomplete="current-password" required><button type="button" data-s="ver">Mostrar</button></div></label>
  <label class="ck"><input type="checkbox" name="lembrar"${lembrado ? ' checked' : ''}> Lembrar meu e-mail neste computador</label>
  <div class="er" id="er" role="alert"></div><button class="bt">Entrar</button>
  <div class="lks"><button type="button" class="lk" data-s="esqueci">Esqueci minha senha</button><button type="button" class="lk" data-s="ajuda">Precisa de ajuda?</button></div>
  <p class="sigilo">Acesso restrito à equipe autorizada. As ações ficam registradas, e os dados de pacientes são sigilosos (LGPD).</p>
  <a class="bt s" href="../" style="text-align:center">← Voltar à página inicial</a>
  ${SG.demo ? '<button type="button" class="lk demo-lk" data-s="caixa">Caixa de e-mails simulada (demonstração)</button>' : ''}`;
  $('#fl').onsubmit = async e => {
    e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)), er = $('#er'), bt = e.target.querySelector('button.bt'); er.textContent = '';
    const em = v.email.trim().toLowerCase();
    try { localStorage.setItem('cg-lembrar', v.lembrar ? em : '') } catch (x) {}
    bt.disabled = true; bt.textContent = 'Entrando…';
    try {
      SG.emailLogin = em;
      const r = await API('auth', { acao: 'login', email: em, senha: v.senha, medico: MED });
      if (r.etapa2) return SG.etapa2(r);
      await entrar(r.usuario);
    } catch (x) { er.textContent = x.message } finally { bt.disabled = false; bt.textContent = 'Entrar' }
  };
}

/* ---------- etapa 2: código do app autenticador, código por e-mail ou código de recuperação ---------- */
SG.etapa2 = (r, modo) => {
  SG.d2 = r; modo = modo || r.modo;
  const txt = { app: 'Digite o código de 6 dígitos que aparece no seu aplicativo autenticador.', email: `Enviamos um código de 6 dígitos para ${E(r.email)}. Ele vale por 10 minutos.`, rec: 'Digite um dos códigos de recuperação que você guardou ao ativar a verificação. Cada código só funciona uma vez.' }[modo];
  $('#fl').innerHTML = `<h2>Verificação em duas etapas</h2><p class="sub2">${txt}</p>
  <label>${modo === 'rec' ? 'Código de recuperação' : 'Código'}<input name="cod" ${modo === 'rec' ? 'placeholder="XXXX-XXXX" autocomplete="off"' : 'inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" placeholder="000000"'} required class="cod"></label>
  <label class="ck"><input type="checkbox" name="confia"> Confiar neste computador por 30 dias</label>
  <div class="er" id="er" role="alert"></div><button class="bt">Verificar</button>
  <div class="lks">${modo !== 'rec' ? '<button type="button" class="lk" data-s="m-rec">Usar código de recuperação</button>' : `<button type="button" class="lk" data-s="m-volta">Voltar ao código</button>`}
  ${modo === 'email' ? '<button type="button" class="lk" data-s="reenviar">Reenviar código</button>' : ''}<button type="button" class="lk" data-s="ajuda">Perdi o acesso</button></div>
  ${modo === 'email' && SG.demo ? `<button type="button" class="lk demo-lk" data-s="caixa" data-para="${E(SG.emailLogin || '')}">Ver o código na caixa de e-mails simulada</button>` : ''}
  <button type="button" class="bt s" data-s="cancelar">Cancelar</button>`;
  $('[name=cod]').focus();
  $('#fl').onsubmit = async e => {
    e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)), er = $('#er'); er.textContent = '';
    try { const x = await API('auth', { acao: 'etapa2', desafio: r.desafio, modo, cod: v.cod.trim(), confia: !!v.confia }); await entrar(x.usuario) }
    catch (x) { if (x.codigo === 'desafio') { telaLogin(); $('#er').textContent = x.message } else er.textContent = x.message }
  };
};

/* ---------- entrada no sistema ---------- */
async function entrar(u) {
  USER = u; $('#auth').hidden = true; $('#app').hidden = false;
  $('#app').innerHTML = '<div class="carregando" role="status">Carregando os dados da clínica…</div>';
  SG.vigia();
  try {
    await SG.pendencias();
    await carregarDados();
  } catch (e) { if (USER) { sair(e.message) } return }
  go(location.hash.slice(1) || ((MED || u.prof && !u.admin && !(u.perm || []).length) && u.prof ? 'med' : 'ini'));
}
// Troca da senha temporária e ativação obrigatória das duas etapas, antes de abrir o sistema.
SG.pendencias = async () => {
  if (USER.mustChange) await SG.espera(() => trocaSenha(true));
  if (USER.precisa2 && !USER.mfa) await SG.espera(() => SG.config2(true));
};

/* ---------- troca de senha ---------- */
function trocaSenha(ob) {
  modal(`<h2>${ob ? 'Defina uma nova senha' : 'Alterar senha'}</h2>${ob ? '<p style="color:var(--mu)">Por segurança, troque a senha temporária antes de continuar.</p>' : ''}
  ${ob ? '' : SG.campoSenha('a', 'Senha atual', 'current-password')}${SG.campoSenha('n', 'Nova senha')}${SG.campoSenha('c', 'Repita a nova senha')}`, async v => {
    const f = SG.fraca(v.n, USER); if (f) return toast(f, 1); if (v.n !== v.c) return toast('As senhas não conferem.', 1);
    try {
      const r = await API('conta', { acao: 'trocarSenha', senha: v.a, nova: v.n });
      USER = r.usuario; $('#md').hidden = true; toast('Senha alterada. Outras sessões abertas foram encerradas.');
      if (ob) SG.conclui(); else draw();
    } catch (e) { SG.erro(e) }
  });
  if (ob) $('#md [data-x=fm]')?.remove();
}

/* ---------- recuperação de senha ---------- */
SG.esqueci = () => {
  modal(`<h2>Recuperar acesso</h2><p style="color:var(--mu)">Informe o e-mail da sua conta. Se ele estiver cadastrado, enviaremos um código de 6 dígitos válido por 10 minutos.</p>
  <label>E-mail ou usuário<input name="email" autocomplete="username" required value="${E($('#fl [name=email]')?.value || '')}"></label>
  <p class="nt2">Não tem acesso ao e-mail? Peça ao administrador da clínica uma senha temporária.</p>`, async v => {
    const em = v.email.trim().toLowerCase();
    try { await API('auth', { acao: 'esqueci', email: em }); SG.redefinir(em) } catch (e) { SG.erro(e) }
  }, 'Enviar código');
};
SG.redefinir = em => {
  modal(`<h2>Digite o código</h2><p style="color:var(--mu)">Se <b>${E(em)}</b> estiver cadastrado, o código foi enviado. Confira também a caixa de spam.</p>
  <label>Código de 6 dígitos<input name="cod" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required class="cod" placeholder="000000"></label>
  ${SG.campoSenha('n', 'Nova senha')}${SG.campoSenha('c', 'Repita a nova senha')}
  ${SG.demo ? `<button type="button" class="lk demo-lk" data-s="caixa" data-para="${E(em)}">Ver o código na caixa de e-mails simulada</button>` : ''}
  <button type="button" class="lk" data-s="esqueci">Pedir outro código</button>`, async v => {
    const f = SG.fraca(v.n, { email: em }); if (f) return toast(f, 1); if (v.n !== v.c) return toast('As senhas não conferem.', 1);
    try {
      await API('auth', { acao: 'redefinir', email: em, cod: v.cod.trim(), nova: v.n });
      $('#md').hidden = true; telaLogin(); $('#fl [name=email]').value = em; toast('Senha redefinida. Entre com a nova senha.');
    } catch (e) { SG.erro(e) }
  }, 'Redefinir senha');
};

/* ---------- verificação em duas etapas ---------- */
SG.config2 = (obrig, senha) => {
  SG.obrig2 = obrig; SG.senha2 = senha;
  modal(`<h2>Ative a verificação em duas etapas</h2><p style="color:var(--mu)">${obrig ? 'Contas com acesso ao financeiro ou à administração precisam de uma segunda etapa no login. ' : ''}Escolha como quer receber o código:</p>
  <div class="esc"><button type="button" class="opc" data-s="cfg-app"><b>Aplicativo autenticador</b><small>Google Authenticator, Microsoft Authenticator ou similar. Recomendado: funciona sem internet.</small></button>
  <button type="button" class="opc" data-s="cfg-email"><b>Código por e-mail</b><small>Enviado para ${E(USER.email)} a cada login.</small></button></div>`, null);
  if (obrig) $('#md [data-x=fm]')?.remove();
};
SG.qr = (txt, el) => {
  const desenha = () => { try { const q = qrcode(0, 'M'); q.addData(txt); q.make(); el.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }) } catch (e) { el.remove() } };
  if (window.qrcode) return desenha();
  const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js'; s.onload = desenha; s.onerror = () => el.remove(); document.head.append(s);
};
SG.cfgApp = async () => {
  let r; try { r = await API('conta', { acao: 'totpInicio', senha: SG.senha2 }) } catch (e) { return SG.erro(e) }
  modal(`<h2>Configurar o aplicativo</h2><ol class="passos2"><li>Abra o aplicativo autenticador e escolha adicionar conta.</li><li>Escaneie o QR code ou digite a chave abaixo.</li><li>Digite o código de 6 dígitos que aparecer.</li></ol>
  <div class="qr" id="qr"></div><p class="chave">Chave: <b>${E(r.segredo.match(/.{1,4}/g).join(' '))}</b></p>
  <label>Código do aplicativo<input name="cod" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required class="cod" placeholder="000000"></label>`, async v => {
    try { const x = await API('conta', { acao: 'totpAtivar', cod: v.cod.trim() }); USER = x.usuario; SG.mostraRec(x.codigos) } catch (e) { SG.erro(e) }
  }, 'Ativar');
  if (SG.obrig2) $('#md [data-x=fm]')?.remove();
  SG.qr(r.uri, $('#qr'));
};
SG.cfgEmail = async () => {
  try { await API('conta', { acao: 'emailInicio', senha: SG.senha2 }) } catch (e) { return SG.erro(e) }
  modal(`<h2>Confirmar o e-mail</h2><p style="color:var(--mu)">Enviamos um código para ${E(USER.email)}. Digite-o para ativar.</p>
  <label>Código<input name="cod" inputmode="numeric" maxlength="6" required class="cod" placeholder="000000" autocomplete="one-time-code"></label>
  ${SG.demo ? `<button type="button" class="lk demo-lk" data-s="caixa" data-para="${E(USER.email)}">Ver o código na caixa de e-mails simulada</button>` : ''}`, async v => {
    try { const x = await API('conta', { acao: 'emailAtivar', cod: v.cod.trim() }); USER = x.usuario; SG.mostraRec(x.codigos) } catch (e) { SG.erro(e) }
  }, 'Ativar');
  if (SG.obrig2) $('#md [data-x=fm]')?.remove();
};
SG.mostraRec = c => {
  modal(`<h2>Guarde seus códigos de recuperação</h2><p style="color:var(--mu)">Use um destes códigos se perder o celular ou não receber o e-mail. Cada um funciona uma vez. Eles não serão mostrados de novo.</p>
  <ul class="recs">${c.map(x => `<li>${E(x)}</li>`).join('')}</ul><button type="button" class="bt s" data-s="copiar-rec" data-v="${E(c.join(' '))}">Copiar códigos</button>`, () => {
    $('#md').hidden = true; const ob = SG.obrig2; SG.obrig2 = false; SG.senha2 = null;
    if (ob) SG.conclui(); else { toast('Verificação em duas etapas configurada.'); draw() }
  }, 'Já guardei');
  $('#md [data-x=fm]')?.remove();
};

/* ---------- minha conta e segurança ---------- */
SG.conta = async () => {
  let r; try { r = await API('conta?acao=atividade') } catch (e) { return SG.erro(e) }
  const u = r.usuario; USER = { ...USER, ...u };
  modal(`<h2>Minha conta e segurança</h2><ul class="ls conta">
  <li><div><b>Senha</b><small>Use pelo menos 10 caracteres, com letras e números.</small></div><button type="button" class="bt s p" data-s="senha">Alterar senha</button></li>
  <li><div><b>Verificação em duas etapas</b><small>${u.mfa ? `Ativa: ${u.mfa === 'totp' ? 'aplicativo autenticador' : 'código por e-mail'} · ${u.rec} códigos de recuperação restantes` : 'Desativada'}${u.precisa2 ? ' · obrigatória para sua conta' : ''}</small></div>
   <span class="acs">${u.mfa ? `<button type="button" class="bt s p" data-s="novos-rec">Novos códigos</button>${u.precisa2 ? '' : '<button type="button" class="bt s p" data-s="desliga2">Desativar</button>'}<button type="button" class="bt s p" data-s="troca2">Trocar método</button>` : '<button type="button" class="bt p" data-s="cfg2">Ativar</button>'}</span></li>
  <li><div><b>Computadores confiáveis</b><small>${u.confia} computador(es) dispensado(s) da segunda etapa por 30 dias.</small></div>${u.confia ? '<button type="button" class="bt s p" data-s="esquecer-conf">Remover todos</button>' : ''}</li>
  <li><div><b>Sessões</b><small>Encerra o acesso em todos os outros computadores e navegadores.</small></div><button type="button" class="bt s p" data-s="encerrar">Encerrar outras sessões</button></li></ul>
  <h3 style="margin:16px 0 8px">Atividade recente da sua conta</h3><ul class="ls">${r.eventos.map(x => `<li><span>${E(x.x)}</span><small>${SG.dt(x.t)}</small></li>`).join('') || '<li><small>Sem registros.</small></li>'}</ul>`, null);
};
SG.pedeSenha = (titulo, fn) => modal(`<h2>${titulo}</h2><p style="color:var(--mu)">Confirme sua senha atual para continuar.</p>${SG.campoSenha('a', 'Senha atual', 'current-password')}`, v => fn(v.a), 'Confirmar');

/* ---------- caixa de e-mails simulada (só no modo demonstração: CLINGEST_DEMO=1) ---------- */
SG.caixa = async (para = '') => {
  let a = [];
  if (para || USER?.admin) { try { a = (await API('emails?para=' + encodeURIComponent(para))).emails } catch (e) { return SG.erro(e) } }
  document.querySelectorAll('.caixa-sim').forEach(x => x.remove());
  const d = document.createElement('div'); d.className = 'caixa-sim'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', 'Caixa de e-mails simulada');
  d.innerHTML = `<div><h2>Caixa de e-mails simulada</h2><p class="demo">Demonstração: num sistema com envio de e-mail configurado, estas mensagens chegariam ao e-mail de cada pessoa.</p>
  ${para ? '' : '<label>Ver os e-mails de<input id="cx-para" placeholder="nome@exemplo.com" autocomplete="off"></label><button type="button" class="bt s" data-s="cx-buscar">Buscar</button>'}
  <ul class="ls mails">${a.map((m, i) => { const c = (m.corpo.match(/\b\d{6}\b/) || [])[0]; return `<li${i === 0 ? ' class="nova"' : ''}><div><b>${E(m.assunto)}</b><small>Para ${E(m.para)} · ${SG.dt(m.t)}</small></div><p>${E(m.corpo).replace(/\n/g, '<br>')}</p>${c ? `<button type="button" class="bt p" data-s="usar-cod" data-c="${c}">Usar o código ${c}</button>` : ''}</li>` }).join('') || '<li><small>Nenhuma mensagem.</small></li>'}</ul>
  <div class="ma"><button type="button" class="bt s" data-s="fecha-caixa">Voltar</button></div></div>`;
  document.body.append(d); (d.querySelector('[data-s=usar-cod]') || d.querySelector('#cx-para') || d.querySelector('[data-s=fecha-caixa]')).focus();
};
SG.fechaCaixa = () => document.querySelectorAll('.caixa-sim').forEach(x => x.remove());
SG.usaCodigo = c => {
  SG.fechaCaixa();
  const campo = [...document.querySelectorAll('input[name=cod]')].find(x => x.offsetParent !== null);
  if (!campo) return toast('Abra a tela do código e tente de novo.', 1);
  campo.value = c;
  const prox = [...campo.form.querySelectorAll('input:not([type=hidden]):not([type=checkbox])')].find(x => !x.value) || campo.form.querySelector('button.bt:not(.s)');
  prox?.focus(); toast('Código preenchido.');
};
addEventListener('keydown', e => { if (e.key === 'Escape' && document.querySelector('.caixa-sim')) { e.stopImmediatePropagation(); SG.fechaCaixa() } }, true);

/* ---------- ajuda e suporte ---------- */
SG.ajuda = () => {
  const s = SG.suporte(), adm = USER ? T('usuarios').find(u => u.admin) : null, wa = String(s.whatsapp || '').replace(/\D/g, '');
  modal(`<h2>Ajuda e suporte</h2><ul class="ls conta">
  <li><div><b>Esqueci minha senha</b><small>Use "Esqueci minha senha" na tela de login: você recebe um código por e-mail. Também pode pedir uma senha temporária ao administrador${adm ? ` (${E(adm.nome)})` : ''}.</small></div></li>
  <li><div><b>Perdi o celular ou não recebo o código</b><small>Entre com um dos códigos de recuperação que você guardou. Sem eles, o administrador pode redefinir a sua verificação em duas etapas.</small></div></li>
  <li><div><b>Minha conta foi bloqueada</b><small>Após 5 senhas erradas o acesso fica bloqueado por alguns minutos, em qualquer computador, e o tempo aumenta a cada novo bloqueio. Aguarde ou redefina a senha.</small></div></li>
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
  else if (a === 'cx-buscar') { const p = $('#cx-para')?.value.trim().toLowerCase(); if (p) SG.caixa(p) }
  else if (a === 'fecha-caixa') SG.fechaCaixa();
  else if (a === 'usar-cod') SG.usaCodigo(b.dataset.c);
  else if (a === 'cancelar') telaLogin();
  else if (a === 'm-rec') SG.etapa2(SG.d2, 'rec'); else if (a === 'm-volta') SG.etapa2(SG.d2);
  else if (a === 'reenviar') { try { await API('auth', { acao: 'reenviar', desafio: SG.d2.desafio }); toast('Enviamos um novo código.') } catch (x) { SG.erro(x) } }
  else if (a === 'continuar') SG.fimAviso();
  else if (a === 'sair-agora') sair();
  else if (!USER) return;
  else if (a === 'conta') SG.conta();
  else if (a === 'senha') trocaSenha(false);
  else if (a === 'cfg2') SG.config2(false);
  else if (a === 'troca2') SG.pedeSenha('Trocar método', s => SG.config2(false, s));
  else if (a === 'cfg-app') SG.cfgApp(); else if (a === 'cfg-email') SG.cfgEmail();
  else if (a === 'novos-rec') SG.pedeSenha('Gerar novos códigos', async s => { try { const r = await API('conta', { acao: 'novosRec', senha: s }); USER = r.usuario; SG.mostraRec(r.codigos) } catch (x) { SG.erro(x) } });
  else if (a === 'desliga2') SG.pedeSenha('Desativar a verificação em duas etapas', async s => { try { const r = await API('conta', { acao: 'desliga2', senha: s }); USER = r.usuario; $('#md').hidden = true; toast('Verificação em duas etapas desativada.') } catch (x) { SG.erro(x) } });
  else if (a === 'esquecer-conf') { try { await API('conta', { acao: 'esquecerConf' }); toast('Computadores confiáveis removidos.'); SG.conta() } catch (x) { SG.erro(x) } }
  else if (a === 'encerrar') { try { const r = await API('conta', { acao: 'encerrar' }); toast(`${r.encerradas} sessão(ões) encerrada(s).`) } catch (x) { SG.erro(x) } }
  else if (a === 'copiar-rec') { try { await navigator.clipboard.writeText(b.dataset.v); toast('Códigos copiados.') } catch (err) { toast('Selecione e copie os códigos manualmente.', 1) } }
  else if (a === 'reset2' && USER.admin) { try { const r = await API('usuarios', { acao: 'reset2', id: b.dataset.id }); DB.usuarios = r.usuarios; toast('Verificação em duas etapas redefinida.'); draw() } catch (x) { SG.erro(x) } }
  else if (a === 'exige2' && USER.admin) { try { await API('usuarios', { acao: 'politica', exige2fa: b.checked }); DB.config = { ...DB.config, exige2fa: b.checked }; toast('Política de acesso atualizada.') } catch (x) { b.checked = !b.checked; SG.erro(x) } }
  else if (a === 'lembrete') {
    const c = by('consultas', b.dataset.id); if (!c) return;
    if (b.dataset.mail) { try { const r = await API('emails', { acao: 'lembrete', consulta: c.id }); c.lembrete = Date.now(); fotografa(); toast(r.enviado ? 'Lembrete enviado por e-mail.' : SG.demo ? 'Lembrete registrado (e-mail simulado).' : 'Lembrete registrado, mas o envio de e-mail não está configurado.'); draw() } catch (x) { SG.erro(x) } }
    else { c.lembrete = Date.now(); log('Enviou lembrete de consulta pelo WhatsApp'); save(); setTimeout(draw, 300) }
  }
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

/* ---------- lembretes de consulta (WhatsApp abre a conversa pronta; e-mail sai pelo servidor) ---------- */
SG.lembretes = () => {
  const am = addD(hoje(), 1), l = T('consultas').filter(c => c.data === am && c.status !== 'Cancelada').sort((a, b) => a.hora.localeCompare(b.hora)), cl = (window.CG_SUPORTE || {}).clinica || 'a clínica';
  return `<div class="cd"><h2>Lembretes de amanhã</h2><ul class="ls">${l.map(c => {
    const p = by('clientes', c.cliente) || {}, tel = String(p.telefone || '').replace(/\D/g, ''), txt = `Olá, ${(p.nome || '').split(' ')[0]}! Lembrete da sua consulta em ${cl} amanhã (${fD(c.data)}) às ${c.hora}. Para confirmar, responda SIM. Para remarcar, responda REMARCAR.`;
    return `<li><span>${c.hora} · ${E(p.nome || '(removido)')}<br><small>${E(nm('funcionarios', c.prof))}</small></span><span class="acs">${c.lembrete ? '<span class="bg ok">Enviado</span>' : ''}${tel ? `<a class="bt s p" data-s="lembrete" data-id="${c.id}" href="https://wa.me/${tel.length <= 11 ? '55' + tel : tel}?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}${p.email ? `<button class="bt s p" data-s="lembrete" data-id="${c.id}" data-mail="1">E-mail</button>` : ''}${!tel && !p.email ? '<small>Sem contato</small>' : ''}</span></li>`;
  }).join('') || '<li><small>Nenhuma consulta amanhã.</small></li>'}</ul></div>`;
};

/* ---------- política de acesso e registro de segurança (aba Usuários) ---------- */
SG.painelAdm = () => {
  const ev = T('seg').slice(0, 60);
  return `<div class="cd" style="margin-top:18px"><h2>Política de acesso</h2><label class="ck"><input type="checkbox" data-s="exige2"${DB.config?.exige2fa !== false ? ' checked' : ''}> Exigir verificação em duas etapas para administração e financeiro</label>
  <p style="color:var(--mu);font-size:.85rem;margin-top:8px">Regras conferidas no servidor: senha com 10+ caracteres, letras e números; bloqueio progressivo após 5 senhas erradas; saída após 20 min sem uso; sessão de até 8 h.</p></div>
  <div class="cd" style="margin-top:18px"><h2>Registro de segurança</h2><div class="tw"><table><thead><tr><th>Quando</th><th>Quem</th><th>Evento</th></tr></thead><tbody>${ev.map(x => `<tr><td>${SG.dt(x.t)}</td><td>${E(x.u)}</td><td>${E(x.x)}</td></tr>`).join('') || '<tr><td class="vz" colspan="3">Sem eventos.</td></tr>'}</tbody></table></div></div>`;
};
