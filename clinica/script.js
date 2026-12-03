/* The Vitality Clinic: menu, dados da clínica (dados.js), equipe, agendamento, animações e carrossel */
(() => {
const C = window.CLINICA || {};
const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
document.documentElement.classList.add('js');

/* ---- Menu móvel ---- */
const menu = $('#menu'), burger = $('.burger');
const fechaMenu = () => { menu.classList.remove('aberto'); burger.setAttribute('aria-expanded', 'false'); };
burger.addEventListener('click', () => burger.setAttribute('aria-expanded', menu.classList.toggle('aberto')));
menu.addEventListener('click', e => { if (e.target.closest('a')) fechaMenu(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') fechaMenu(); });

/* ---- Dados da clínica ---- */
const end = C.endereco || {};
const V = {
  ...C,
  enderecoCompleto: [end.rua, end.bairro, `${end.cidade || ''} - ${end.uf || ''}`, end.cep && 'CEP ' + end.cep].filter(Boolean).join(', '),
  enderecoCurto: `${end.rua || ''}<br>${end.bairro || ''}, ${end.cidade || ''}`,
  horariosHtml: (C.horarios || []).map(h => `${esc(h[0])}, ${esc(h[1])}`).join('<br>'),
  horariosTexto: (C.horarios || []).map(h => `${h[0]}, ${h[1]}`).join(' · ')
};
$$('[data-d]').forEach(el => {
  const k = el.dataset.d, v = V[k];
  if (v == null) return;
  if (k === 'horariosHtml' || k === 'enderecoCurto') el.innerHTML = k === 'enderecoCurto' ? esc(end.rua) + '<br>' + esc(end.bairro) + ', ' + esc(end.cidade) : v;
  else el.textContent = v;
});
$$('[data-legal]').forEach(ul => {
  ul.innerHTML = (C.responsaveis || []).map(r => `<li><b>${esc(r.funcao)}</b><br>${esc(r.nome)} · ${esc(r.registro)}</li>`).join('') +
    (C.registroCRM ? `<li>Registro do estabelecimento: ${esc(C.registroCRM)}</li>` : '');
});
if (C.demonstrativo) $$('[data-demo]').forEach(el => el.hidden = false);

/* WhatsApp: só aparece se houver número */
const wa = String(C.whatsapp || '').replace(/\D/g, '');
$$('[data-wa]').forEach(a => {
  if (!wa) { a.hidden = true; return; }
  a.hidden = false;
  a.href = `https://wa.me/${wa}?text=${encodeURIComponent('Olá! Gostaria de agendar uma consulta.')}`;
  a.target = '_blank'; a.rel = 'noopener';
});

/* Mapa: link sempre; mapa incorporado se houver o link de incorporação */
const q = encodeURIComponent(V.enderecoCompleto);
$$('[data-maps]').forEach(a => a.href = 'https://www.google.com/maps/search/?api=1&query=' + q);
const mapa = $('[data-mapa]');
if (mapa && /^https:\/\/www\.google\.com\/maps\/embed/.test(C.mapaEmbed || '')) {
  mapa.innerHTML = `<iframe title="Mapa com a localização da clínica" src="${esc(C.mapaEmbed)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>`;
  mapa.classList.add('com-mapa');
}

/* ---- Equipe ---- */
const ini = n => n.replace(/^(Dra?\.)\s*/, '').split(' ').filter(Boolean).map(p => p[0]).slice(0, 2).join('').toUpperCase();
$$('[data-equipe]').forEach(box => {
  const area = box.dataset.equipe;
  const lista = (C.equipe || []).filter(p => area === 'todas' || p.area === area);
  if (!lista.length) { box.closest('section')?.remove(); return; }
  box.innerHTML = lista.map(p => `<article class="pessoa">
    ${p.foto ? `<img src="${esc(p.foto)}" alt="" width="96" height="96" loading="lazy">` : `<span class="avatar" aria-hidden="true">${esc(ini(p.nome))}</span>`}
    <div><h3>${esc(p.nome)}</h3><p class="cargo">${esc(p.cargo)}</p><p class="reg">${esc(p.registro)}</p><p>${esc(p.sobre)}</p></div>
  </article>`).join('');
});

/* ---- Dados estruturados para o Google (schema.org) ---- */
const ld = {
  '@context': 'https://schema.org', '@type': 'MedicalClinic', name: C.nome, legalName: C.razaoSocial,
  telephone: C.telefone, email: C.email, image: new URL('assets/og-imagem.jpg', location.href).href,
  address: { '@type': 'PostalAddress', streetAddress: end.rua, addressLocality: end.cidade, addressRegion: end.uf, postalCode: end.cep, addressCountry: 'BR' },
  medicalSpecialty: ['Nutrition', 'Cardiovascular', 'PhysicalTherapy'],
  openingHours: C.horariosGoogle || []
};
const sc = document.createElement('script'); sc.type = 'application/ld+json'; sc.textContent = JSON.stringify(ld); document.head.append(sc);

/* ---- Perguntas frequentes: uma aberta por vez ---- */
$$('.faq details').forEach(d => d.addEventListener('toggle', () => d.open && $$('.faq details').forEach(o => o !== d && (o.open = false))));

/* ---- Aparecer suavemente ao rolar ---- */
$$('.cab,.bloco-in,.car,.faixa,.mapa,.duas>div,.ag>*').forEach(el => el.dataset.r = '');
$$('.grade4,.grade3,.difs,.mvv,.info,.passos,.check,.equipe').forEach(g => [...g.children].forEach((el, i) => { el.dataset.r = ''; el.style.setProperty('--i', i); }));
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('vis'); io.unobserve(e.target); } }), { threshold: .12, rootMargin: '0px 0px -5% 0px' });
$$('[data-r]').forEach(el => io.observe(el));
new MutationObserver(() => $$('.equipe>*:not([data-r])').forEach((el, i) => { el.dataset.r = ''; el.style.setProperty('--i', i); io.observe(el); })).observe(document.body, { childList: true, subtree: true });

/* ---- Barra de leitura e topo compacto ---- */
const topo = $('.topo'), barra = $('.progresso');
let espera = false;
function aoRolar() {
  const y = scrollY, max = document.documentElement.scrollHeight - innerHeight;
  barra.style.setProperty('--p', max > 0 ? y / max : 0);
  topo.classList.toggle('rolou', y > 20); espera = false;
}
addEventListener('scroll', () => { if (!espera) { espera = true; requestAnimationFrame(aoRolar); } }, { passive: true });
aoRolar();

/* ---- Carrossel de fotos (botões, pontos e setas do teclado) ---- */
const car = $('.car');
if (car) {
  let i = 0, t;
  const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ctl = document.createElement('div'); ctl.className = 'car-ctl'; car.append(ctl);
  const lista = () => $$('.slide', car);
  const btn = (txt, rot, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.setAttribute('aria-label', rot); b.onclick = () => { fn(); reinicia(); }; return b; };
  function mostra(n) {
    const s = lista(); if (!s.length) return;
    i = (n + s.length) % s.length;
    s.forEach((x, k) => { x.classList.toggle('on', k === i); x.setAttribute('aria-hidden', k !== i); x.setAttribute('aria-label', `Foto ${k + 1} de ${s.length}`); });
    ctl.innerHTML = ''; if (s.length < 2) return;
    ctl.append(btn('‹', 'Foto anterior', () => mostra(i - 1)));
    s.forEach((_, k) => { const d = btn('', 'Ir para a foto ' + (k + 1), () => mostra(k)); d.className = 'dot' + (k === i ? ' on' : ''); if (k === i) d.setAttribute('aria-current', 'true'); ctl.append(d); });
    ctl.append(btn('›', 'Próxima foto', () => mostra(i + 1)));
  }
  function reinicia() { clearInterval(t); if (!parado) t = setInterval(() => { if (!document.hidden) mostra(i + 1); }, 7000); }
  car.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') { mostra(i - 1); reinicia(); } if (e.key === 'ArrowRight') { mostra(i + 1); reinicia(); } });
  car.addEventListener('mouseenter', () => clearInterval(t)); car.addEventListener('mouseleave', reinicia);
  car.addEventListener('focusin', () => clearInterval(t)); car.addEventListener('focusout', reinicia);
  mostra(0); reinicia();
}

/* ---- Agendamento online ----
   1) valida os dados; 2) confirma o telefone com código de 6 dígitos (simulado: sem SMS real, o código aparece na tela);
   3) envia para a API do ClinGest (POST /api/solicitacoes), que grava no MongoDB. O pedido aparece no ClinGest em
      Atendimento › Solicitações do site, em qualquer computador. Sem servidor (página aberta sem a API), o pedido fica
      só neste navegador, como demonstração. */
const fa = $('#form-ag');
if (fa) {
  const CHAVE = 'clingest-solicitacoes';
  const ESP = { nutricionista: 'Nutrição: nutricionista', nutrologo: 'Nutrição: nutrólogo', fisioterapia: 'Fisioterapia', cardiologia: 'Cardiologia', massoterapia: 'Massoterapia' };
  const dia = n => { const d = new Date(); d.setDate(d.getDate() + n); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const data = $('#ag-data'); data.min = dia(1); data.max = dia(90);
  const h = location.hash.slice(1); if (ESP[h]) fa.esp.value = h;
  const tel = $('#ag-tel'), erro = $('#ag-erro'), fc = $('#ag-cod'), ok = $('#ag-ok');
  tel.addEventListener('input', () => {
    const d = tel.value.replace(/\D/g, '').slice(0, 11);
    tel.value = d.length > 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length > 6 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : d.length > 2 ? `(${d.slice(0, 2)}) ${d.slice(2)}` : d;
  });
  const avisaData = () => {
    erro.hidden = true; data.removeAttribute('aria-invalid');
    if (!data.value) return;
    const w = new Date(data.value + 'T12:00').getDay();
    if (w === 0) { erro.textContent = 'A clínica não abre aos domingos. Escolha outra data.'; erro.hidden = false; data.setAttribute('aria-invalid', 'true') }
    else if (w === 6 && fa.periodo.value === 'Tarde') { erro.textContent = 'Aos sábados o atendimento é só pela manhã.'; erro.hidden = false }
  };
  data.addEventListener('change', avisaData); $$('input[name=periodo]', fa).forEach(r => r.addEventListener('change', avisaData));
  const falha = (el, msg, campo) => { el.textContent = msg; el.hidden = false; campo?.setAttribute('aria-invalid', 'true'); campo?.focus(); };
  let pedido = null, cod = null;
  const novoCodigo = () => { cod = { c: String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, '0'), exp: Date.now() + 10 * 60e3, tent: 0, env: Date.now() }; $('#ag-c-demo').textContent = cod.c; };
  fa.addEventListener('submit', e => {
    e.preventDefault(); erro.hidden = true; $$('[aria-invalid]', fa).forEach(x => x.removeAttribute('aria-invalid'));
    const v = Object.fromEntries(new FormData(fa));
    if (v.site) return;                                   // armadilha para robôs
    if (!v.esp) return falha(erro, 'Escolha a especialidade.', fa.esp);
    if (!v.data || v.data < data.min || v.data > data.max) return falha(erro, 'Escolha uma data entre amanhã e os próximos 90 dias.', data);
    if (new Date(v.data + 'T12:00').getDay() === 0) return falha(erro, 'A clínica não abre aos domingos. Escolha outra data.', data);
    if (!v.periodo) return falha(erro, 'Escolha o período: manhã ou tarde.', fa.periodo[0]);
    if (new Date(v.data + 'T12:00').getDay() === 6 && v.periodo === 'Tarde') return falha(erro, 'Aos sábados o atendimento é só pela manhã.', fa.periodo[0]);
    if (v.nome.trim().length < 3 || !/\s/.test(v.nome.trim())) return falha(erro, 'Informe o seu nome completo.', fa.nome);
    if (v.telefone.replace(/\D/g, '').length < 10) return falha(erro, 'Informe um telefone com DDD.', tel);
    if (v.email && !fa.email.checkValidity()) return falha(erro, 'Confira o e-mail informado.', fa.email);
    if (!fa.aceite.checked) return falha(erro, 'Para enviar, marque a concordância com a Política de privacidade.', fa.aceite);
    pedido = v;
    if (C.verificacaoTelefone === 'desligada') return envia();
    novoCodigo(); $('#ag-tel-m').textContent = v.telefone; fa.hidden = true; fc.hidden = false; $('#ag-c-erro').hidden = true; fc.cod.value = ''; fc.cod.focus();
  });
  $('#ag-voltar').onclick = () => { fc.hidden = true; fa.hidden = false; tel.focus(); };
  $('#ag-reenviar').onclick = () => {
    const ce = $('#ag-c-erro');
    if (Date.now() - cod.env < 60e3) return falha(ce, `Aguarde ${Math.ceil((60e3 - (Date.now() - cod.env)) / 1000)} segundos para pedir outro código.`);
    novoCodigo(); ce.hidden = true; fc.cod.value = ''; fc.cod.focus();
  };
  fc.addEventListener('submit', e => {
    e.preventDefault(); const ce = $('#ag-c-erro'), c = fc.cod.value.trim();
    if (!cod || cod.exp < Date.now()) return falha(ce, 'O código expirou. Clique em "Reenviar código".', fc.cod);
    if (c !== cod.c) { if (++cod.tent >= 5) { cod = null; return falha(ce, 'Código bloqueado após 5 tentativas. Clique em "Reenviar código".', fc.cod) } return falha(ce, 'Código incorreto. Confira e tente de novo.', fc.cod) }
    envia();
  });
  async function envia() {
    const v = pedido, btn = fc.hidden ? fa.querySelector('button[type=submit]') : fc.querySelector('button[type=submit]');
    btn.disabled = true;
    let prot = null;
    try {
      const r = await fetch('/api/solicitacoes', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...v, nome: v.nome.trim(), email: v.email.trim(), msg: v.msg.trim(), aceite: !!fa.aceite.checked, telVerificado: C.verificacaoTelefone !== 'desligada' }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) prot = j.protocolo;
      else if (r.status !== 404) { btn.disabled = false; fc.hidden = true; fa.hidden = false; return falha(erro, (j.erro || 'Não foi possível enviar agora.') + ` Se preferir, ligue para a clínica: ${C.telefone || ''}.`) }
    } catch (x) { /* sem servidor: segue para o modo demonstração */ }
    if (!prot) {
      // Sem a API (site aberto sem o servidor): guarda neste navegador, só para demonstração.
      prot = 'VC-' + Date.now().toString(36).toUpperCase().slice(-6);
      const s = { id: prot, criada: new Date().toISOString(), nome: v.nome.trim(), telefone: v.telefone, email: v.email.trim(), esp: ESP[v.esp], tipo: v.tipo, data: v.data, periodo: v.periodo, msg: v.msg.trim(), status: 'Nova', origem: 'site' };
      try { let a = []; try { a = JSON.parse(localStorage.getItem(CHAVE)) || [] } catch (x) {} a.push(s); localStorage.setItem(CHAVE, JSON.stringify(a)) } catch (x) {}
    }
    btn.disabled = false;
    $('#ag-prot').textContent = prot; fa.hidden = true; fc.hidden = true; ok.hidden = false; ok.focus(); ok.scrollIntoView({ block: 'center' });
  }
}
})();
